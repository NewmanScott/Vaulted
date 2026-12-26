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
    <Modal isOpen={isOpen} onClose={onClose} className="flex max-h-[85vh] max-w-xl flex-col">
      <div className="flex shrink-0 items-center justify-between gap-4 border-b border-white/5 p-6 sm:p-10">
        <div className="flex items-center gap-3">
          <div className="flex size-6 items-center justify-center rounded-sm bg-white" aria-hidden>
            <div className="size-3 rotate-45 bg-black" />
          </div>
          <ModalTitle>Add Game</ModalTitle>
        </div>
        <ModalCloseButton onClose={onClose} />
      </div>

      <div className="shrink-0 space-y-4 px-6 pt-6 sm:px-10 sm:pt-10">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-subtle" aria-hidden />
          <input
            type="search"
            data-autofocus
            aria-label="Search for a game to add"
            placeholder="Search..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
            className="w-full rounded-full border border-white/10 bg-white/5 py-4 pl-12 pr-6 text-sm font-medium transition-colors focus:border-white/30"
          />
        </div>
        {results.length > 0 && (
          <p className="text-xs text-subtle">Pick a status for each game, then add it.</p>
        )}
        {addError && <FormError>{addError}</FormError>}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-6 pt-4 sm:p-10 sm:pt-4" aria-busy={searching}>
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
                className="space-y-3 rounded-lg border border-white/5 bg-white/[0.02] p-4 transition-colors hover:bg-white/[0.04]"
              >
                <div className="flex items-center gap-4">
                  <div className="h-16 w-12 shrink-0 overflow-hidden rounded border border-white/5 bg-raised">
                    {g.coverUrl ? (
                      <img
                        src={getHighResCoverUrl(g.coverUrl)!}
                        alt=""
                        width={48}
                        height={64}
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
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-bold tracking-tight text-white/90">{g.title}</h3>
                    <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-subtle tabular-nums">
                      {formatReleaseYear(g.releaseYear)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAdd(g)}
                    disabled={addingId !== null}
                    aria-label={`Add ${g.title} to collection`}
                    className="inline-flex min-h-10 shrink-0 items-center rounded-full bg-white px-4 text-[10px] font-black uppercase tracking-widest text-black transition-colors hover:bg-gray-200 disabled:cursor-not-allowed disabled:bg-white/50"
                  >
                    {isAdding ? "Adding…" : "Add"}
                  </button>
                </div>
                <StatusSelector
                  size="sm"
                  label={`Status for ${g.title}`}
                  value={selectedStatus}
                  onChange={(status) => updateStatus(g.igdbId, status)}
                />
              </div>
            );
          })
        ) : (
          <p className="py-20 text-center text-xs text-subtle">
            {trimmedQuery ? `No games found for "${trimmedQuery}".` : "Search by title to find a game."}
          </p>
        )}
      </div>
    </Modal>
  );
}
