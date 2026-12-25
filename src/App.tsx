import { useState, useEffect, useCallback } from "react";
import { MotionConfig } from "motion/react";
import { api } from "./lib/api";
import { describeApiError } from "./lib/apiError";
import { isCollectionStats } from "./lib/collectionStats";
import { getToken, setToken, clearToken } from "./lib/auth";
import {
  Game,
  GameStatus,
  IGDBGame,
  User,
  UserProfile,
  CollectionStats,
  ViewMode,
  SortOption,
  SortOrder,
  StatusFilter,
} from "./types";
import { AddGameModal } from "./components/AddGameModal";
import { EditGameModal } from "./components/EditGameModal";
import { AuthModal } from "./components/AuthModal";
import { ProfileModal } from "./components/ProfileModal";
import { StatsModal } from "./components/StatsModal";
import { Header } from "./components/Header";
import { Footer } from "./components/Footer";
import { SubNavigation } from "./components/SubNavigation";
import { GameGrid } from "./components/GameGrid";
import { RemoveGameModal } from "./components/RemoveGameModal";

/** Turns an API failure into a sentence a person can act on. */
type FetchGamesOptions = {
  page?: number;
  status?: StatusFilter;
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortOption>("addedAt");
  const [order, setOrder] = useState<SortOrder>("desc");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [limit, setLimit] = useState(10);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [error, setError] = useState<string | null>(null);

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isStatsModalOpen, setIsStatsModalOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);
  const [gamePendingRemoval, setGamePendingRemoval] = useState<Game | null>(null);

  const fetchGames = useCallback(
    async (overrides?: FetchGamesOptions) => {
      if (!getToken()) {
        setGames([]);
        setTotal(0);
        setLoading(false);
        return;
      }

      const nextPage = overrides?.page ?? page;
      const nextStatus = overrides?.status ?? statusFilter;

      setLoading(true);
      setError(null);
      try {
        const { data } = await api.get("/api/games", {
          params: { page: nextPage, search, sort, order, limit, status: nextStatus },
        });
        setGames(data.games || []);
        setTotal(data.total || 0);
      } catch (err: any) {
        console.error("Failed to fetch games:", err);
        if (err.response?.status !== 401) {
          setError(describeApiError(err, "Your games couldn't be loaded. Try again."));
        }
      } finally {
        setLoading(false);
      }
    },
    [page, search, sort, order, limit, statusFilter]
  );

  const loadSession = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setAuthLoading(false);
      return;
    }
    try {
      const { data } = await api.get("/api/auth/me");
      setUser({ id: data.id, username: data.username });
    } catch {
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
    const onLogout = () => {
      setUser(null);
      setGames([]);
      setTotal(0);
    };
    window.addEventListener("vaulted:logout", onLogout);
    return () => window.removeEventListener("vaulted:logout", onLogout);
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setGames([]);
      setTotal(0);
      setLoading(false);
      return;
    }
    const timer = setTimeout(() => {
      fetchGames();
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchGames, user, authLoading]);

  const handleLogin = async (username: string, password: string) => {
    const { data } = await api.post("/api/auth/login", { username, password });
    setToken(data.token);
    setUser(data.user);
    setPage(1);
    setError(null);
  };

  const handleRegister = async (username: string, password: string) => {
    const { data } = await api.post("/api/auth/register", { username, password });
    setToken(data.token);
    setUser(data.user);
    setPage(1);
    setError(null);
  };

  const loadProfile = useCallback(async (): Promise<UserProfile> => {
    const { data } = await api.get("/api/auth/me");
    return {
      username: data.username,
      firstName: data.firstName || "",
      lastName: data.lastName || "",
      email: data.email || "",
      dateOfBirth: data.dateOfBirth || "",
    };
  }, []);

  const saveProfile = async (profile: Omit<UserProfile, "username">) => {
    await api.patch("/api/auth/profile", profile);
  };

  const loadStats = useCallback(async (): Promise<CollectionStats> => {
    const { data } = await api.get("/api/games/stats");
    if (!isCollectionStats(data)) {
      throw new Error("The stats service isn't reachable. Restart the server and try again.");
    }
    return data;
  }, []);

  const handleLogout = () => {
    clearToken();
    setUser(null);
    setGames([]);
    setTotal(0);
    setIsAddModalOpen(false);
    setIsProfileModalOpen(false);
    setIsStatsModalOpen(false);
    setIsEditModalOpen(false);
    setSelectedGame(null);
    setGamePendingRemoval(null);
  };

  const handleAddGame = async (gameData: IGDBGame) => {
    const status = gameData.status ?? "playing";
    try {
      await api.post("/api/games", {
        igdbId: gameData.igdbId,
        title: gameData.title,
        coverUrl: gameData.coverUrl,
        releaseYear: gameData.releaseYear,
        status,
      });
      setIsAddModalOpen(false);
      setStatusFilter(status);
      setPage(1);
      await fetchGames({ page: 1, status });
    } catch (err: any) {
      console.error("Failed to add game:", err);
      throw new Error(describeApiError(err, `${gameData.title} wasn't added. Try again.`));
    }
  };

  const handleUpdateGame = async (id: string, updates: Partial<Game>) => {
    try {
      await api.patch(`/api/games/${id}`, updates);
    } catch (err: any) {
      console.error("Failed to update game:", err);
      throw new Error(describeApiError(err, "Your changes weren't saved. Try again."));
    }
    setIsEditModalOpen(false);
    setSelectedGame(null);
    await fetchGames();
  };

  const handleRemoveGame = async (game: Game) => {
    try {
      await api.delete(`/api/games/${game._id}`);
    } catch (err: any) {
      console.error("Failed to delete game:", err);
      throw new Error(describeApiError(err, `${game.title} wasn't removed. Try again.`));
    }
    await fetchGames();
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-xs text-subtle" role="status">
        Opening your vault…
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className="flex min-h-screen min-w-[375px] flex-col bg-canvas font-sans text-ink selection:bg-white selection:text-black">
      <div className="sticky top-0 z-50">
      <Header
        search={search}
        setSearch={setSearch}
        setPage={setPage}
        user={user}
        onLoginClick={() => setIsAuthModalOpen(true)}
        onAddClick={() => setIsAddModalOpen(true)}
        onProfileClick={() => setIsProfileModalOpen(true)}
        onStatsClick={() => setIsStatsModalOpen(true)}
        onLogout={handleLogout}
      />

      <SubNavigation
        viewMode={viewMode}
        setViewMode={setViewMode}
        sort={sort}
        order={order}
        setSort={setSort}
        setOrder={setOrder}
        setPage={setPage}
        limit={limit}
        setLimit={setLimit}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
      />
      </div>

      <main className="flex-1 overflow-auto py-4 sm:py-6 lg:py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
          {error && (
            <div
              role="alert"
              className="mb-8 flex items-center justify-between gap-4 rounded-xl border border-danger/30 bg-danger/10 px-4 py-2 text-sm text-danger"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="inline-flex min-h-10 shrink-0 items-center rounded-md px-3 text-[10px] font-bold uppercase tracking-widest transition-colors hover:bg-danger/10 hover:text-white"
              >
                Dismiss
              </button>
            </div>
          )}
          <GameGrid
            loading={loading}
            games={games}
            viewMode={viewMode}
            isLoggedIn={user !== null}
            search={search}
            statusFilter={statusFilter}
            onEdit={(game) => {
              setSelectedGame(game);
              setIsEditModalOpen(true);
            }}
            onDelete={setGamePendingRemoval}
          />
        </div>
      </main>

      {user && (
        <Footer page={page} total={total} totalPages={totalPages} setPage={setPage} limit={limit} />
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
        />
      )}

      {user && (
        <StatsModal isOpen={isStatsModalOpen} onClose={() => setIsStatsModalOpen(false)} onLoad={loadStats} />
      )}

      {user && (
        <AddGameModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          onAdd={handleAddGame}
          defaultStatus="playing"
        />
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
    </div>
    </MotionConfig>
  );
}
