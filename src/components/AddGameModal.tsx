import { useState, useEffect, useRef } from "react";
import { Search, Loader2 } from "lucide-react";
import { NoCover } from "./NoCover";
import { vaulted, VaultedClientError } from "../lib/vaultedClient";
import { getHighResCoverUrl } from "../lib/coverUrl";
import { GameStatus, IGDBGame } from "../types";
import { formatReleaseYear } from "../lib/format";
import { STATUS_OPTIONS } from "../lib/gameStatus";
import { cn } from "../lib/utils";
import { StatusSelector } from "./StatusSelector";
import { primaryButtonClass, secondaryButtonClass } from "./controlStyles";
import { FormError, Modal, ModalCloseButton, ModalTitle } from "./Modal";

interface AddGameModalProps {
  isOpen: boolean;
  /** Escape, the close button and Done all close it. */
  onClose: () => void;
  /** Rejects with a user-facing message when the game can't be added. */
  onAdd: (game: IGDBGame) => Promise<void>;
  defaultStatus: GameStatus;
}

const statusLabel = (status: GameStatus) => STATUS_OPTIONS.find((option) => option.value === status)?.label ?? status;

/**
 * The Add Game palette. It stays open after each Add, so a user can add several Games in one
 * visit; a result already in the Collection shows its Status there and can't be added again.
 */
export function AddGameModal({ isOpen, onClose, onAdd, defaultStatus }: AddGameModalProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<IGDBGame[]>([]);
  const [searching, setSearching] = useState(false);
  const [statusByGame, setStatusByGame] = useState<Record<number, GameStatus>>({});
  /** Catalog titles known to be in the Collection, with their Status there. */
  const [inCollection, setInCollection] = useState<Record<number, GameStatus>>({});
  /** Catalog titles added during this visit to the palette. */
  const [addedIds, setAddedIds] = useState<ReadonlySet<number>>(() => new Set());
  const [addingId, setAddingId] = useState<number | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  /** Each failed Add's message, kept on the row it belongs to. */
  const [addErrors, setAddErrors] = useState<Record<number, string>>({});
  const statusByGameRef = useRef<Record<number, GameStatus>>({});

  const updateStatus = (igdbId: number, status: GameStatus) => {
    statusByGameRef.current = { ...statusByGameRef.current, [igdbId]: status };
    setStatusByGame((prev) => ({ ...prev, [igdbId]: status }));
  };

  const readStatus = (igdbId: number): GameStatus =>
    statusByGameRef.current[igdbId] ?? statusByGame[igdbId] ?? defaultStatus;

  /** Looks up which of these results are already in the Collection. Failing only leaves the chips off. */
  const checkCollection = async (igdbIds: number[], isStale: () => boolean = () => false) => {
    try {
      const found = await vaulted.games.statusesOf(igdbIds);
      if (isStale() || found.length === 0) return;
      setInCollection((prev) => {
        const next = { ...prev };
        for (const { igdbId, status } of found) next[igdbId] = status;
        return next;
      });
    } catch (error) {
      console.error("Collection check failed:", error);
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    if (!query.trim()) {
      setResults([]);
      setSearching(false);
      setSearchError(null);
      return;
    }

    let stale = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const found = await vaulted.catalog.search(query);
        if (stale) return;
        setResults(found);
        void checkCollection(
          found.map((game) => game.igdbId),
          () => stale
        );
      } catch (error) {
        if (stale) return;
        console.error("Search failed:", error);
        setResults([]);
        // One sentence for every search failure: a server's own wording would say nothing more useful here.
        setSearchError("Search isn't working right now. Check your connection and try again.");
      } finally {
        if (!stale) setSearching(false);
      }
    }, 500);

    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, isOpen]);

  useEffect(() => {
    if (!isOpen) {
      setQuery("");
      setResults([]);
      setStatusByGame({});
      setInCollection({});
      setAddedIds(new Set());
      setAddingId(null);
      setSearching(false);
      setSearchError(null);
      setAddErrors({});
      statusByGameRef.current = {};
    }
  }, [isOpen]);

  useEffect(() => {
    if (!results.length) return;

    const next = { ...statusByGameRef.current };
    for (const game of results) {
      if (next[game.igdbId] === undefined) {
        next[game.igdbId] = defaultStatus;
      }
    }
    statusByGameRef.current = next;
    setStatusByGame((prev) => {
      const merged = { ...prev };
      for (const game of results) {
        if (merged[game.igdbId] === undefined) {
          merged[game.igdbId] = defaultStatus;
        }
      }
      return merged;
    });
  }, [results, defaultStatus]);

  const setAddError = (igdbId: number, message: string | null) =>
    setAddErrors((prev) => {
      const next = { ...prev };
      if (message) next[igdbId] = message;
      else delete next[igdbId];
      return next;
    });

  const handleAdd = async (game: IGDBGame) => {
    if (addingId !== null || inCollection[game.igdbId] !== undefined) return;

    const status = readStatus(game.igdbId);
    setAddingId(game.igdbId);
    setAddError(game.igdbId, null);
    try {
      await onAdd({
        igdbId: game.igdbId,
        title: game.title,
        coverUrl: game.coverUrl,
        releaseYear: game.releaseYear,
        genres: game.genres,
        platforms: game.platforms,
        status,
      });
      setInCollection((prev) => ({ ...prev, [game.igdbId]: status }));
      setAddedIds((prev) => new Set(prev).add(game.igdbId));
    } catch (err) {
      setAddError(game.igdbId, err instanceof VaultedClientError ? err.message : `${game.title} wasn't added. Try again.`);
      // Already there (added in another tab, say): look it up so the row shows where it is.
      if (err instanceof VaultedClientError && err.status === 409) void checkCollection([game.igdbId]);
    } finally {
      setAddingId(null);
    }
  };

  const trimmedQuery = query.trim();
  const addedCount = addedIds.size;

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="flex max-h-[80vh] max-w-2xl flex-col">
      <div className="sr-only">
        <ModalTitle>Add Game</ModalTitle>
      </div>
      <div className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-2 sm:px-5">
        <Search className="size-5 shrink-0 text-muted" aria-hidden />
        <input
          type="search"
          data-autofocus
          aria-label="Search for a game to add"
          placeholder="Add a Game: search by title"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
          className="min-h-12 min-w-0 flex-1 bg-transparent text-base text-ink"
        />
        <ModalCloseButton onClose={onClose} className="m-0" />
      </div>
      {results.length > 0 && (
        <div className="shrink-0 border-b border-line px-5 py-2">
          <p className="text-xs text-muted">
            <span className="text-muted">{results.length}</span> results · pick a Status, then add
          </p>
        </div>
      )}
      <div className="flex-1 overflow-y-auto p-2" aria-busy={searching}>
        {searching ? (
          <div className="flex flex-col items-center justify-center gap-3 py-20 text-muted" role="status">
            <Loader2 className="size-6 animate-spin" aria-hidden />
            <p className="text-xs">Searching…</p>
          </div>
        ) : searchError ? (
          <div className="py-16 text-center">
            <FormError>{searchError}</FormError>
          </div>
        ) : results.length > 0 ? (
          results.map((g) => {
            const selectedStatus = readStatus(g.igdbId);
            const isAdding = addingId === g.igdbId;
            const ownedStatus = inCollection[g.igdbId];
            const isOwned = ownedStatus !== undefined;
            const wasAdded = addedIds.has(g.igdbId);
            const addError = addErrors[g.igdbId];
            // aria-disabled, not disabled, so a button that just did its job keeps focus and Escape still reaches the dialog.
            const unavailable = isOwned || addingId !== null;
            return (
              <div
                key={g.igdbId}
                className="grid grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-2 rounded-lg px-3 py-3 transition-colors hover:bg-line"
              >
                <div className="row-span-2 h-[53px] w-10 shrink-0 self-start overflow-hidden rounded-lg bg-surface">
                  {g.coverUrl ? (
                    <img
                      src={getHighResCoverUrl(g.coverUrl)!}
                      alt=""
                      width={40}
                      height={53}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <NoCover />
                  )}
                </div>
                <div className="flex min-w-0 items-baseline gap-2">
                  <h3 className="truncate text-sm font-semibold text-ink">{g.title}</h3>
                  <span className="shrink-0 text-xs font-medium text-muted">
                    {formatReleaseYear(g.releaseYear)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleAdd(g)}
                  aria-disabled={unavailable}
                  aria-label={wasAdded ? `${g.title} added to collection` : `Add ${g.title} to collection`}
                  className={cn(secondaryButtonClass, "shrink-0", wasAdded && "aria-disabled:opacity-100")}
                >
                  {isAdding ? "Adding…" : wasAdded ? (
                    <>
                      Added <span aria-hidden>✓</span>
                    </>
                  ) : (
                    "Add"
                  )}
                </button>
                <div className="col-span-2 flex flex-col gap-2">
                  {isOwned ? (
                    <p className="w-fit rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-muted">
                      In Collection · {statusLabel(ownedStatus)}
                    </p>
                  ) : (
                    <StatusSelector
                      size="sm"
                      label={`Status for ${g.title}`}
                      value={selectedStatus}
                      onChange={(status) => updateStatus(g.igdbId, status)}
                    />
                  )}
                  {addError && <FormError>{addError}</FormError>}
                </div>
              </div>
            );
          })
        ) : (
          <p className="py-16 text-center text-xs text-muted">
            {trimmedQuery ? `No games found for "${trimmedQuery}".` : "Search by title to find a game."}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center justify-between gap-3 border-t border-line px-5 py-3">
        <p className="text-xs text-muted" aria-live="polite">
          {addedCount > 0 ? (
            <>
              <span className="text-muted">{addedCount}</span> added · keep searching or finish
            </>
          ) : (
            "Add as many as you like"
          )}
        </p>
        <button
          type="button"
          onClick={onClose}
          className={addedCount > 0 ? primaryButtonClass : secondaryButtonClass}
        >
          Done
        </button>
      </div>
    </Modal>
  );
}
