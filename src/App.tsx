import { useState, useEffect, useCallback, useRef } from "react";
import { flushSync } from "react-dom";
import { Shuffle } from "lucide-react";
import { MotionConfig } from "motion/react";
import { LOGOUT_EVENT, vaulted, VaultedClientError } from "./lib/vaultedClient";
import { downloadGames, type ExportFormat } from "./lib/collectionExport";
import { useCollectionView } from "./lib/useCollectionView";
import { openTitleId, titlePath, useOpenTitleId } from "./lib/titleUrl";
import { useTitlePage } from "./lib/useTitlePage";
import { useQuickChanges } from "./lib/useQuickChanges";
import { getToken, setToken, clearToken } from "./lib/auth";
import { savedLayout, saveLayout } from "./lib/savedChoices";
import {
  AuthSession,
  Game,
  GameChanges,
  GameStatus,
  IGDBGame,
  Recommendation,
  SuggestionMode,
  TitleDetails,
  User,
  UserProfile,
  ViewMode,
} from "./types";
import { AddGameModal } from "./components/AddGameModal";
import { ImportModal } from "./components/ImportModal";
import { EditGameModal } from "./components/EditGameModal";
import { AuthModal } from "./components/AuthModal";
import { ProfileModal } from "./components/ProfileModal";
import { StatsModal } from "./components/StatsModal";
import { YearInReviewModal } from "./components/YearInReviewModal";
import { SuggestGameModal } from "./components/SuggestGameModal";
import { RecommendGameModal } from "./components/RecommendGameModal";
import { Header } from "./components/Header";
import { Footer } from "./components/Footer";
import { SubNavigation } from "./components/SubNavigation";
import { CollectionFilters } from "./components/CollectionFilters";
import { GameGrid } from "./components/GameGrid";
import { TitlePage } from "./components/TitlePage";
import { RemoveGameModal } from "./components/RemoveGameModal";
import { pageWidthClass, quietButtonClass, secondaryButtonClass } from "./components/controlStyles";
import { cn } from "./lib/utils";
import { Toaster, useToast } from "./components/Toast";
import { STATUS_FILTERS, statusLabel } from "./lib/gameStatus";

/** How long a removed Game can be brought back before it is deleted. */
const UNDO_WINDOW_MS = 6000;

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>(savedLayout);

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isStatsModalOpen, setIsStatsModalOpen] = useState(false);
  const [isYearInReviewOpen, setIsYearInReviewOpen] = useState(false);
  const [isSuggestOpen, setIsSuggestOpen] = useState(false);
  const [isRecommendOpen, setIsRecommendOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);
  const [gamePendingRemoval, setGamePendingRemoval] = useState<Game | null>(null);
  /** Games the user removed that the server may still hold: in their Undo window, or being deleted. */
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(() => new Set());
  const toasts = useToast();
  /** Games added since Add Game or Recommend a Game last opened, for the summary when it closes. */
  const addedThisVisit = useRef<{ title: string; status: GameStatus }[]>([]);

  const { view, actions: collection } = useCollectionView(!authLoading && user !== null);
  const { page, search, sort, order, limit, status: statusFilter, platform, genre, choices, loading, error } = view;
  const isFiltered = platform !== null || genre !== null;
  /** The title whose page is open in place of the Collection. */
  const titleId = useOpenTitleId();
  const titlePage = useTitlePage(user ? titleId : null, view.games);
  const quickChanges = useQuickChanges({
    showToast: toasts.show,
    refresh: collection.refresh,
    statusFilter,
    // Focus moves off the card only if it was there: a card left mid-batch shouldn't steal it.
    onLeaving: (id) => {
      const card = document.querySelector(`[data-game-id="${CSS.escape(id)}"]`);
      if (card?.contains(document.activeElement)) moveFocusOffCard(id);
    },
  });
  const games = quickChanges.apply(view.games.filter((game) => !hiddenIds.has(game._id)));
  const total = view.total - (view.games.length - games.length);
  const totalPages = Math.max(1, Math.ceil(total / limit));

  /** No Games because they couldn't be loaded, which doesn't mean an empty Collection. */
  const loadFailed = error !== null && games.length === 0;

  // The server counts a removed Game until its Undo window closes, so it can still offer a page of nothing else.
  const onlyHiddenGames = view.games.length > 0 && games.length === 0;
  useEffect(() => {
    if (onlyHiddenGames) collection.pageEmptied();
  }, [onlyHiddenGames, view.games, collection.pageEmptied]);

  // The page that had focus is gone: a title's page starts at the top, and leaving it goes back to its cover.
  const shownTitleId = useRef(titleId);
  /** The title just left. A load takes its cover away, and focus with it, so it gets focus again after. */
  const coverToFocus = useRef<number | null>(null);
  useEffect(() => {
    // Back can change the page under an open dialog, which keeps focus until it closes.
    if (document.querySelector('[role="dialog"]')) return;
    const changed = shownTitleId.current !== titleId;
    if (changed) {
      coverToFocus.current = titleId === null ? shownTitleId.current : null;
      shownTitleId.current = titleId;
    }
    const left = coverToFocus.current;
    if ((!changed && left === null) || (titleId === null && loading)) return;

    const cover = left === null ? null : document.querySelector<HTMLElement>(`main a[href="${titlePath(left)}"]`);
    if (!changed && document.activeElement !== document.body) {
      // The player has moved on.
      if (document.activeElement !== cover) coverToFocus.current = null;
      return;
    }
    (cover ?? document.querySelector<HTMLElement>("main"))?.focus({ preventScroll: true });
  });

  const loadSession = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setAuthLoading(false);
      return;
    }
    try {
      const account = await vaulted.auth.me();
      setUser({ id: account.id, username: account.username });
    } catch {
      // Another tab may have changed the password meanwhile, and saved a new token.
      if (getToken() !== token) return await loadSession();
      clearToken();
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  useEffect(() => {
    const onLogout = () => setUser(null);
    window.addEventListener(LOGOUT_EVENT, onLogout);
    return () => window.removeEventListener(LOGOUT_EVENT, onLogout);
  }, []);

  const startSession = (session: AuthSession) => {
    setToken(session.token);
    setUser({ id: session.user.id, username: session.user.username });
  };

  const handleLogin = async (username: string, password: string) => {
    startSession(await vaulted.auth.login(username, password));
  };

  const handleRegister = async (username: string, password: string) => {
    startSession(await vaulted.auth.register(username, password));
  };

  const loadProfile = useCallback(async (): Promise<UserProfile> => {
    const { id: _id, ...profile } = await vaulted.auth.me();
    return profile;
  }, []);

  const saveProfile = async (profile: Omit<UserProfile, "username">) => {
    await vaulted.auth.updateProfile(profile);
  };

  const latestUser = useRef(user);
  latestUser.current = user;
  const changePassword = async (currentPassword: string, newPassword: string) => {
    const { token } = await vaulted.auth.changePassword(currentPassword, newPassword);
    // Logging out while it was on its way must not log back in.
    if (latestUser.current?.id === user?.id) setToken(token);
  };

  /** Whether a deletion went through although its answer was lost: the server no longer takes this session. */
  const accountIsGone = async (err: unknown) => {
    const answered = err instanceof VaultedClientError && err.status !== null && err.status < 500;
    if (answered) return false;
    return vaulted.auth.me().then(
      () => false,
      (check) => check instanceof VaultedClientError && check.status === 401
    );
  };

  const deleteAccount = async (password: string) => {
    const token = getToken();
    try {
      await vaulted.auth.deleteAccount(password);
    } catch (err) {
      if (!(await accountIsGone(err))) {
        // It may have failed after some Games were deleted.
        void collection.refresh();
        throw err;
      }
    }
    // Someone else may have logged in from another tab while it was on its way: show their Collection.
    if (getToken() && getToken() !== token) return window.location.reload();
    // Before logging out, which would send a removal still in its Undo window.
    clearToken();
    handleLogout();
    toasts.show({ message: "Your account and its Collection are deleted." });
  };

  const loadStats = useCallback(() => vaulted.games.stats(), []);
  const loadYearInReview = useCallback(() => vaulted.games.yearInReview(), []);

  const latestHiddenIds = useRef(hiddenIds);
  latestHiddenIds.current = hiddenIds;
  const handleExport = async (format: ExportFormat) => {
    try {
      const everyGame = await vaulted.games.all();
      // The latest ones: a removal may have been undone while the Games were loading.
      downloadGames(everyGame.filter((game) => !latestHiddenIds.current.has(game._id)), format);
    } catch (err) {
      toasts.show({
        tone: "error",
        // A removal's Undo may be on screen; replacing it would delete that Game early.
        wait: true,
        message: err instanceof VaultedClientError ? err.message : "Your Collection couldn't be exported. Try again.",
      });
    }
  };

  const suggestGame = (mode: SuggestionMode, after?: string) =>
    vaulted.games.suggest({ mode, after, exclude: hiddenIds });

  // Leaving the page ends any Undo window now, so the removal is sent while the page can still send it.
  useEffect(() => {
    window.addEventListener("pagehide", toasts.flush);
    return () => window.removeEventListener("pagehide", toasts.flush);
  }, [toasts.flush]);

  const handleLogout = () => {
    // Settles a pending removal while the token is still there to send it with.
    toasts.flush();
    clearToken();
    setUser(null);
    collection.loggedOut();
    setIsAddModalOpen(false);
    addedThisVisit.current = [];
    setIsProfileModalOpen(false);
    setIsStatsModalOpen(false);
    setIsYearInReviewOpen(false);
    setIsSuggestOpen(false);
    setIsRecommendOpen(false);
    setIsImportOpen(false);
    setIsEditModalOpen(false);
    setSelectedGame(null);
    setGamePendingRemoval(null);
  };

  const handleAddGame = async (gameData: IGDBGame) => {
    const status = gameData.status ?? "playing";
    const added = await vaulted.games.add({
      igdbId: gameData.igdbId,
      title: gameData.title,
      coverUrl: gameData.coverUrl,
      releaseYear: gameData.releaseYear,
      genres: gameData.genres,
      platforms: gameData.platforms,
      status,
    });
    titlePage.gameChanged(added.igdbId, added);
    addedThisVisit.current.push({ title: gameData.title, status });
  };

  /** Shows what was added in one visit to a dialog, once it closes: one toast, and a view that includes it all. */
  const showAddedGames = ({ keepView = openTitleId() !== null } = {}) => {
    const added = addedThisVisit.current;
    addedThisVisit.current = [];
    if (added.length === 0) return;

    const what = added.length === 1 ? added[0].title : `${added.length} Games`;
    // From a title's page there is no view to show them in, and going back must find it as the player left it.
    if (keepView) {
      toasts.show({ message: added.length === 1 ? `Added ${what} to ${statusLabel(added[0].status)}.` : `Added ${what}.` });
      void collection.refresh();
      return;
    }
    const statuses = new Set(added.map((game) => game.status));
    // Showing what was added turns these off, which should not go unsaid.
    const cleared = isFiltered ? " Platform and Genre filters cleared." : "";
    const allGames = { label: "All Games", onAction: () => collection.filterByStatus("all") };

    if (statuses.size === 1) {
      const [status] = statuses;
      toasts.show(
        statusFilter !== status
          ? { message: `Added ${what}. Showing ${statusLabel(status)}.${cleared}`, action: allGames }
          : { message: `Added ${what} to ${statusLabel(status)}.${cleared}` }
      );
      void collection.showAddedGame(status);
    } else if (statusFilter === "all" && !isFiltered) {
      toasts.show({ message: `Added ${what}.` });
      void collection.refresh();
    } else {
      toasts.show({ message: `Added ${what}. Showing All Games.${cleared}` });
      void collection.showAddedGame("all");
    }
  };

  /** Goes up each time Recommend a Game closes, so an Add can tell whether the visit it began in is over. */
  const recommendVisit = useRef(0);
  const addRecommendation = async (title: Recommendation) => {
    const visit = recommendVisit.current;
    try {
      await handleAddGame({ ...title, status: "backlog" });
    } catch (err) {
      // The dialog closed before the answer came, so it can't show it. After logging out nobody is there to tell.
      if (visit !== recommendVisit.current && getToken()) {
        toasts.show({
          tone: "error",
          wait: true,
          message: err instanceof VaultedClientError ? err.message : `${title.title} wasn't added. Try again.`,
        });
      }
      throw err;
    }
    if (visit === recommendVisit.current) return;
    if (getToken()) showAddedGames();
    else addedThisVisit.current = [];
  };

  const addFromTitlePage = async (title: TitleDetails, status: GameStatus) => {
    try {
      await handleAddGame({ ...title, status });
    } catch (err) {
      // Already there (added in another tab, say): loading the Collection again brings the player's Game to the page.
      if (err instanceof VaultedClientError && err.status === 409) void collection.refresh();
      // The page was left before the answer came, so it can't show it. After logging out nobody is there to tell.
      if (openTitleId() !== title.igdbId && getToken()) {
        toasts.show({
          tone: "error",
          wait: true,
          message: err instanceof VaultedClientError ? err.message : `${title.title} wasn't added. Try again.`,
        });
      }
      throw err;
    }
    if (getToken()) showAddedGames({ keepView: true });
    else addedThisVisit.current = [];
  };

  const openEdit = (game: Game) => {
    setSelectedGame(game);
    setIsEditModalOpen(true);
  };

  const handleUpdateGame = async (id: string, updates: GameChanges) => {
    const saved = await vaulted.games.update(id, updates);
    titlePage.gameChanged(saved.igdbId, saved);
    // Closed at once, since closing puts focus back on the card, which may be about to leave.
    flushSync(() => {
      setIsEditModalOpen(false);
      setSelectedGame(null);
    });
    toasts.show({ message: `Saved ${saved.title}.` });
    const leaves =
      openTitleId() === null &&
      ((statusFilter !== "all" && saved.status !== statusFilter) || (platform !== null && saved.platformId !== platform.id));
    if (leaves) moveFocusOffCard(id);
    await collection.refresh();
  };

  /** The button that clears the filters goes away with them, so focus moves to the collection. */
  const clearFilters = () => {
    collection.clearFilters();
    document.querySelector<HTMLElement>("main")?.focus();
  };

  /** Sends the delete once the Undo window closes. If it fails, the refresh brings the Game back. */
  const commitRemoval = async (game: Game) => {
    // The account was deleted, and the Game with it.
    if (!getToken()) return;
    try {
      await vaulted.games.remove(game);
      titlePage.gameChanged(game.igdbId, null);
    } catch (err) {
      toasts.show({
        tone: "error",
        // Another removal's Undo may be on screen; replacing it would delete that Game early.
        wait: true,
        message: err instanceof VaultedClientError ? err.message : `${game.title} wasn't removed. Try again.`,
      });
    } finally {
      await collection.refresh();
      unhide(game._id);
    }
  };

  const hide = (id: string) => setHiddenIds((ids) => new Set(ids).add(id));
  const unhide = (id: string) =>
    setHiddenIds((ids) => {
      const next = new Set(ids);
      next.delete(id);
      return next;
    });

  /**
   * The removed card held focus (its Remove button opened the dialog), so focus moves to the card
   * that takes its place, or the one before it; with no cards left, to the collection itself.
   */
  const moveFocusOffCard = (id: string) => {
    const card = document.querySelector<HTMLElement>(`[data-game-id="${CSS.escape(id)}"]`);
    const neighbour = (card?.nextElementSibling ?? card?.previousElementSibling) as HTMLElement | null;
    requestAnimationFrame(() => {
      const target = neighbour?.isConnected ? neighbour.querySelector<HTMLElement>("a, button") : null;
      (target ?? document.querySelector<HTMLElement>("main"))?.focus();
    });
  };

  const handleRemoveGame = (game: Game) => {
    moveFocusOffCard(game._id);
    hide(game._id);
    toasts.show({
      message: `Removed ${game.title}.`,
      duration: UNDO_WINDOW_MS,
      action: {
        label: "Undo",
        onAction: () => unhide(game._id),
      },
      onExpire: () => void commitRemoval(game),
    });
  };

  // Shortcuts: / searches, A opens Add Game, 1–5 pick a Status filter.
  // They stay out of the way while typing, while a dialog or menu has focus, and with modifier keys.
  const filterByStatus = useRef(collection.filterByStatus);
  filterByStatus.current = collection.filterByStatus;
  useEffect(() => {
    if (!user) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="dialog"], [role="menu"]')) return;
      if (document.querySelector('[role="dialog"]')) return;

      if (e.key === "/") {
        const field = Array.from(document.querySelectorAll<HTMLInputElement>("input[data-collection-search]")).find(
          (input) => input.offsetParent !== null
        );
        if (!field) return;
        e.preventDefault();
        field.focus();
      } else if (e.key === "a" || e.key === "A") {
        e.preventDefault();
        setIsAddModalOpen(true);
      } else if (/^[1-9]$/.test(e.key) && openTitleId() === null) {
        const filter = STATUS_FILTERS[Number(e.key) - 1];
        if (!filter) return;
        e.preventDefault();
        filterByStatus.current(filter.value);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [user]);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-xs text-muted" role="status">
        Opening your collection…
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className="flex min-h-screen min-w-[375px] flex-col bg-canvas font-sans text-ink selection:bg-accent selection:text-accent-ink">
      <div className="relative z-50">
      <Header
        search={search}
        onSearch={collection.search}
        showSearch={titleId === null}
        user={user}
        onLoginClick={() => setIsAuthModalOpen(true)}
        onAddClick={() => setIsAddModalOpen(true)}
        onProfileClick={() => setIsProfileModalOpen(true)}
        onRecommendClick={() => setIsRecommendOpen(true)}
        onStatsClick={() => setIsStatsModalOpen(true)}
        onExport={(format) => void handleExport(format)}
        onImportClick={() => {
          // A removed Game still in its Undo window would count as already in the Collection.
          toasts.flush();
          setIsImportOpen(true);
        }}
        onLogout={handleLogout}
      />

      {titleId === null && (
        <SubNavigation
          viewMode={viewMode}
          onViewModeChange={(mode) => {
            saveLayout(mode);
            setViewMode(mode);
          }}
          sort={sort}
          order={order}
          onSortBy={collection.sortBy}
          limit={limit}
          onPageSizeChange={collection.setPageSize}
          statusFilter={statusFilter}
          onFilterByStatus={collection.filterByStatus}
          isFiltered={user !== null && isFiltered}
          filters={
            user && (
              <CollectionFilters
                choices={choices}
                platform={platform}
                genre={genre}
                onFilterByPlatform={collection.filterByPlatform}
                onFilterByGenre={collection.filterByGenre}
                onClear={clearFilters}
              />
            )
          }
        />
      )}
      </div>

      <main tabIndex={-1} className="flex-1 overflow-auto py-4 outline-none sm:py-6 lg:py-10">
        <div className={pageWidthClass}>
          {titleId !== null ? (
            <TitlePage
              key={titleId}
              page={titlePage}
              isLoggedIn={user !== null}
              isRemoved={titlePage.owned?.game != null && hiddenIds.has(titlePage.owned.game._id)}
              onRetry={() => {
                titlePage.retry();
                document.querySelector<HTMLElement>("main")?.focus();
              }}
              onEdit={openEdit}
              onAdd={addFromTitlePage}
            />
          ) : (
            <>
              {error && (
                <div
                  role="alert"
                  className="mb-8 flex items-center justify-between gap-4 rounded-lg border border-danger/30 bg-danger/10 px-4 py-2 text-sm text-danger"
                >
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={loadFailed ? () => void collection.refresh() : collection.dismissError}
                    className={cn(quietButtonClass, "shrink-0")}
                  >
                    {loadFailed ? "Try again" : "Dismiss"}
                  </button>
                </div>
              )}
              {user && statusFilter === "backlog" && (
                <button type="button" onClick={() => setIsSuggestOpen(true)} className={cn(secondaryButtonClass, "mb-4 sm:mb-6")}>
                  <Shuffle className="size-4" aria-hidden />
                  Suggest a Game
                </button>
              )}
              {!loadFailed && (
                <GameGrid
                  loading={loading}
                  games={games}
                  viewMode={viewMode}
                  isLoggedIn={user !== null}
                  search={search}
                  statusFilter={statusFilter}
                  isFiltered={isFiltered}
                  onClearFilters={clearFilters}
                  onEdit={openEdit}
                  onRemove={setGamePendingRemoval}
                  onQuickChange={(game, changes, options) => void quickChanges.change(game, changes, options)}
                  onReleaseHold={(game) => void quickChanges.release(game)}
                  onAddClick={() => setIsAddModalOpen(true)}
                />
              )}
            </>
          )}
        </div>
      </main>

      {user && titleId === null && !loadFailed && (
        <Footer page={page} total={total} totalPages={totalPages} onGoToPage={collection.goToPage} limit={limit} />
      )}

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onLogin={handleLogin}
        onRegister={handleRegister}
      />

      {user && (
        <ProfileModal
          isOpen={isProfileModalOpen}
          onClose={() => setIsProfileModalOpen(false)}
          onLoad={loadProfile}
          onSave={saveProfile}
          onChangePassword={changePassword}
          onExport={handleExport}
          onDeleteAccount={deleteAccount}
        />
      )}

      {user && (
        <StatsModal
          isOpen={isStatsModalOpen}
          onClose={() => setIsStatsModalOpen(false)}
          onLoad={loadStats}
          onYearInReviewClick={() => {
            setIsStatsModalOpen(false);
            setIsYearInReviewOpen(true);
          }}
        />
      )}

      {user && (
        <YearInReviewModal
          isOpen={isYearInReviewOpen}
          onClose={() => setIsYearInReviewOpen(false)}
          onLoad={loadYearInReview}
        />
      )}

      {user && (
        <SuggestGameModal
          isOpen={isSuggestOpen}
          onClose={() => setIsSuggestOpen(false)}
          onSuggest={suggestGame}
          onStart={(game) => {
            setIsSuggestOpen(false);
            void quickChanges.change(game, { status: "playing" });
          }}
          onAddClick={() => {
            setIsSuggestOpen(false);
            setIsAddModalOpen(true);
          }}
        />
      )}

      {user && (
        <RecommendGameModal
          isOpen={isRecommendOpen}
          onClose={() => {
            setIsRecommendOpen(false);
            recommendVisit.current++;
            showAddedGames();
          }}
          onRecommend={vaulted.games.recommend}
          onAdd={addRecommendation}
        />
      )}

      {user && (
        <AddGameModal
          isOpen={isAddModalOpen}
          onClose={() => {
            setIsAddModalOpen(false);
            showAddedGames();
          }}
          onAdd={handleAddGame}
          defaultStatus="playing"
        />
      )}

      {isImportOpen && user && (
        <ImportModal onClose={() => setIsImportOpen(false)} onImported={() => void collection.refresh()} />
      )}

      {isEditModalOpen && selectedGame && user && (
        <EditGameModal
          game={selectedGame}
          isOpen={isEditModalOpen}
          onClose={() => {
            setIsEditModalOpen(false);
            setSelectedGame(null);
          }}
          onUpdate={handleUpdateGame}
        />
      )}

      {user && (
        <RemoveGameModal
          game={gamePendingRemoval}
          onClose={() => setGamePendingRemoval(null)}
          onConfirm={handleRemoveGame}
        />
      )}
      <Toaster toast={toasts.toast} onSettle={toasts.settle} />
    </div>
    </MotionConfig>
  );
}
