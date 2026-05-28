import { useState, useEffect, useRef } from "react";
import { motion } from "motion/react";
import { Search, X, Loader2 } from "lucide-react";
import { api } from "../lib/api";
import { getHighResCoverUrl } from "../lib/coverUrl";
import { GameStatus, IGDBGame } from "../types";
import { StatusSelector } from "./StatusSelector";

interface AddGameModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (game: IGDBGame) => Promise<void>;
  defaultStatus: GameStatus;
}

export function AddGameModal({ isOpen, onClose, onAdd, defaultStatus }: AddGameModalProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<IGDBGame[]>([]);
  const [searching, setSearching] = useState(false);
  const [statusByGame, setStatusByGame] = useState<Record<number, GameStatus>>({});
  const [addingId, setAddingId] = useState<number | null>(null);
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
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const { data } = await api.post("/api/igdb/search", { query });
        setResults(data);
      } catch (error) {
        console.error("Search failed:", error);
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

  if (!isOpen) return null;

  const handleRetrieve = async (game: IGDBGame) => {
    if (addingId !== null) return;

    setAddingId(game.igdbId);
    try {
      await onAdd({
        igdbId: game.igdbId,
        title: game.title,
        coverUrl: game.coverUrl,
        releaseYear: game.releaseYear,
        status: readStatus(game.igdbId),
      });
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/95 backdrop-blur-sm"
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="relative bg-[#0f0f0f] border border-white/10 w-full max-w-xl rounded-2xl overflow-hidden flex flex-col max-h-[80vh] shadow-[0_0_100px_rgba(0,0,0,1)]"
      >
        <div className="p-10 border-b border-white/5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-6 h-6 bg-white flex items-center justify-center rounded-sm">
              <div className="w-3 h-3 bg-black rotate-45" />
            </div>
            <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-white/40">Add Game</h2>
          </div>
          <button type="button" onClick={onClose} className="text-gray-500 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-10 pb-0 shrink-0 space-y-4">
          <div className="relative">
            <Search className="absolute left-4 top-4 text-gray-500 w-5 h-5" />
            <input
              type="text"
              placeholder="Search..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-full py-4 pl-12 pr-6 text-sm focus:outline-none focus:border-white/30 transition-all font-medium"
            />
          </div>
          {results.length > 0 && (
            <p className="text-[10px] uppercase font-bold tracking-widest text-gray-500">
              Choose a list for each game, then retrieve
            </p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-10 pt-4 space-y-4">
          {searching ? (
            <div className="flex items-center justify-center py-20 opacity-30">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          ) : results.length > 0 ? (
            results.map((g) => {
              const selectedStatus = readStatus(g.igdbId);
              return (
                <div
                  key={g.igdbId}
                  className="bg-white/[0.01] border border-white/5 p-4 rounded-lg hover:bg-white/[0.04] transition-all space-y-3"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-16 bg-gray-900 rounded border border-white/5 overflow-hidden flex-shrink-0">
                      {g.coverUrl ? (
                        <img
                          src={getHighResCoverUrl(g.coverUrl)!}
                          alt={g.title}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[8px] text-white/10 font-bold p-1 text-center uppercase">
                          No Img
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="font-bold text-sm tracking-tight text-white/90 truncate">{g.title}</h4>
                      <p className="text-gray-500 text-[10px] uppercase font-bold tracking-tighter mt-1">
                        {g.releaseYear || "TBA"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRetrieve(g)}
                      disabled={addingId === g.igdbId}
                      className="bg-white text-black px-4 py-1.5 rounded-full text-[10px] font-black uppercase hover:scale-105 transition-transform shrink-0 disabled:opacity-50"
                    >
                      Retrieve
                    </button>
                  </div>
                  <StatusSelector
                    size="sm"
                    value={selectedStatus}
                    onChange={(status) => updateStatus(g.igdbId, status)}
                  />
                </div>
              );
            })
          ) : (
            <div className="text-center py-20 opacity-20 text-[10px] uppercase font-bold tracking-[0.2em]">
              Ready for input
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
