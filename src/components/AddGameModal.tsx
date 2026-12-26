import { useState, useEffect, useRef } from "react";
import { Search, Loader2 } from "lucide-react";
import { vaulted, VaultedClientError } from "../lib/vaultedClient";
import { getHighResCoverUrl } from "../lib/coverUrl";
import { GameStatus, IGDBGame } from "../types";
import { formatReleaseYear } from "../lib/format";
import { StatusSelector } from "./StatusSelector";
import { FormError, Modal, ModalCloseButton, ModalTitle } from "./Modal";

interface AddGameModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Rejects with a user-facing message when the game can't be added. */
  onAdd: (game: IGDBGame) => Promise<void>;
  defaultStatus: GameStatus;
}

export function AddGameModal({ isOpen, onClose, onAdd, defaultStatus }: AddGameModalProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<IGDBGame[]>([]);
  const [searching, setSearching] = useState(false);
  const [statusByGame, setStatusByGame] = useState<Record<number, GameStatus>>({});
  const [addingId, setAddingId] = useState<number | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const statusByGameRef = useRef<Record<number, GameStatus>>({});

  const updateStatus = (igdbId: number, status: GameStatus) => {
    statusByGameRef.current = { ...statusByGameRef.current, [igdbId]: status };
    setStatusByGame((prev) => ({ ...prev, [igdbId]: status }));
  };

  const readStatus = (igdbId: number): GameStatus =>
    statusByGameRef.current[igdbId] ?? statusByGame[igdbId] ?? defaultStatus;

  useEffect(() => {
    if (!isOpen) return;

    if (!query.trim()) {
      setResults([]);
      setSearchError(null);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const found = await vaulted.catalog.search(query);
        setResults(found);
      } catch (error) {
        console.error("Search failed:", error);
        setResults([]);
        // One sentence for every search failure: a server's own wording would say nothing more useful here.
        setSearchError("Search isn't working right now. Check your connection and try again.");
      } finally {
        setSearching(false);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [query, isOpen]);

  useEffect(() => {
    if (!isOpen) {
      setQuery("");
      setResults([]);
      setStatusByGame({});
      setAddingId(null);
      setSearchError(null);
      setAddError(null);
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

  const handleAdd = async (game: IGDBGame) => {
    if (addingId !== null) return;

    setAddingId(game.igdbId);
    setAddError(null);
    try {
      await onAdd({
        igdbId: game.igdbId,
        title: game.title,
        coverUrl: game.coverUrl,
        releaseYear: game.releaseYear,
        status: readStatus(game.igdbId),
      });
    } catch (err) {
      setAddError(err instanceof VaultedClientError ? err.message : `${game.title} wasn't added. Try again.`);
    } finally {
      setAddingId(null);
    }
  };

  const trimmedQuery = query.trim();

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="flex max-h-[80vh] max-w-2xl flex-col">
      <ModalTitle className="sr-only">Add Game</ModalTitle>
      <div className="flex shrink-0 items-center gap-3 border-b border-white/10 px-4 py-2 sm:px-5">
        <Search className="size-5 shrink-0 text-subtle" aria-hidden />
        <input
          type="search"
          data-autofocus
          aria-label="Search for a game to add"
          placeholder="Add a Game: search by title"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
          className="min-h-12 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-subtle"
        />
        <ModalCloseButton onClose={onClose} className="m-0" />
      </div>
      {(results.length > 0 || addError) && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/5 px-5 py-2">
          {results.length > 0 && (
            <p className="text-xs text-subtle">
              <span className="tabular-nums text-muted">{results.length}</span> results · pick a Status, then add
            </p>
          )}
          {addError && <FormError>{addError}</FormError>}
        </div>
      )}
      <div className="flex-1 overflow-y-auto p-2" aria-busy={searching}>
        {searching ? (
          <div className="flex flex-col items-center justify-center gap-3 py-20 text-subtle" role="status">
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
            return (
              <div
                key={g.igdbId}
                className="grid grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-2 rounded-lg px-3 py-3 transition-colors hover:bg-white/[0.03]"
              >
                <div className="row-span-2 h-[53px] w-10 shrink-0 self-start overflow-hidden rounded bg-raised">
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
                    <div className="flex h-full w-full items-center justify-center p-1 text-center text-[8px] font-bold uppercase text-subtle">
                      No cover
                    </div>
                  )}
                </div>
                <div className="flex min-w-0 items-baseline gap-2">
                  <h3 className="truncate text-sm font-bold text-ink">{g.title}</h3>
                  <span className="shrink-0 text-xs font-medium text-subtle tabular-nums">
                    {formatReleaseYear(g.releaseYear)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleAdd(g)}
                  disabled={addingId !== null}
                  aria-label={`Add ${g.title} to collection`}
                  className="inline-flex min-h-9 shrink-0 items-center rounded-lg border border-white/15 px-3.5 text-xs font-bold text-ink transition-colors hover:border-white hover:bg-white hover:text-black disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isAdding ? "Adding…" : "Add"}
                </button>
                <div className="col-span-2">
                  <StatusSelector
                    size="sm"
                    label={`Status for ${g.title}`}
                    value={selectedStatus}
                    onChange={(status) => updateStatus(g.igdbId, status)}
                  />
                </div>
              </div>
            );
          })
        ) : (
          <p className="py-16 text-center text-xs text-subtle">
            {trimmedQuery ? `No games found for "${trimmedQuery}".` : "Search by title to find a game."}
          </p>
        )}
      </div>
    </Modal>
  );
}
