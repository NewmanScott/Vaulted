import { useState, useEffect, useRef } from "react";
import { Search } from "lucide-react";
import { NoCover } from "./NoCover";
import { vaulted, VaultedClientError } from "../lib/vaultedClient";
import { getHighResCoverUrl } from "../lib/coverUrl";
import { GameStatus, IGDBGame } from "../types";
import { formatReleaseYear } from "../lib/format";
import { STATUS_OPTIONS } from "../lib/gameStatus";
import { cn } from "../lib/utils";
import { StatusSelector } from "./StatusSelector";
import { TitleLink } from "./TitleLink";
import { fieldInputClass, primaryButtonClass, secondaryButtonClass } from "./controlStyles";
import { FormError, Modal, ModalBody, ModalFooter, ModalHeader, ModalLoading } from "./Modal";

interface AddGameModalProps {
  isOpen: boolean;
  /** Escape, the close button, Done and opening a title's page all close it. */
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
    <Modal isOpen={isOpen} onClose={onClose} className="max-w-2xl">
      <ModalHeader onClose={onClose}>Add Game</ModalHeader>
      <div className="shrink-0 space-y-2 border-b border-line px-5 py-4 sm:px-6">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            data-autofocus
            aria-label="Search for a game to add"
            placeholder="Add a Game: search by title"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
            className={cn(fieldInputClass, "pl-10")}
          />
        </div>
        {results.length > 0 && (
          <p className="text-xs text-muted">
            {results.length} results · pick a Status, then add
          </p>
        )}
      </div>
      {/* The rows have their own padding, for their hover fill: with it they line up with the header. */}
      <ModalBody className="p-2 sm:p-3" aria-busy={searching}>
        {searching ? (
          <ModalLoading>Searching…</ModalLoading>
        ) : searchError ? (
          <div className="p-3">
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
                className="grid grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-2 rounded-lg px-3 py-3 transition-colors hover:bg-surface"
              >
                {/* The title beside it is the same link, so keyboards and screen readers get one. */}
                <TitleLink
                  igdbId={g.igdbId}
                  onOpened={onClose}
                  tabIndex={-1}
                  aria-hidden
                  className="row-span-2 h-[53px] w-10 shrink-0 self-start overflow-hidden rounded-lg bg-surface transition-[filter] hover:brightness-110"
                >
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
                </TitleLink>
                <div className="flex min-w-0 items-baseline gap-2">
                  <h3 className="min-w-0 text-sm font-semibold text-ink">
                    <TitleLink igdbId={g.igdbId} onOpened={onClose} className="block truncate leading-11 hover:underline">
                      {g.title}
                    </TitleLink>
                  </h3>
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
      </ModalBody>
      <ModalFooter>
        <p className="flex-1 text-xs text-muted" aria-live="polite">
          {addedCount > 0 ? (
            <>
              {addedCount} added · keep searching or finish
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
      </ModalFooter>
    </Modal>
  );
}
