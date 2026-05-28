import { useState, useEffect } from "react";
import { motion } from "motion/react";
import { X, Loader2 } from "lucide-react";
import { CollectionStats } from "../types";
import { STATUS_OPTIONS } from "../lib/gameStatus";

interface StatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoad: () => Promise<CollectionStats>;
}

const labelClass = "block text-[10px] uppercase font-black tracking-[0.2em] text-gray-500 mb-3";

const statCardClass =
  "rounded-xl border border-white/5 bg-white/[0.02] py-4 px-4 text-center";

function formatRating(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${value.toFixed(1)} / 10`;
}

export function StatsModal({ isOpen, onClose, onLoad }: StatsModalProps) {
  const [stats, setStats] = useState<CollectionStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setStats(null);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    setStats(null);
    onLoad()
      .then(setStats)
      .catch((err: any) => {
        const status = err.response?.status;
        if (status === 404) {
          setError("Stats API unavailable. Restart the dev server and try again.");
        } else {
          setError(err.response?.data?.error || err.message || "Failed to load stats.");
        }
      })
      .finally(() => setLoading(false));
  }, [isOpen, onLoad]);

  if (!isOpen) return null;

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
        className="relative max-h-[90vh] w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-[#0f0f0f] shadow-[0_0_100px_rgba(0,0,0,1)]"
      >
        <div className="max-h-[90vh] overflow-y-auto p-10">
          <div className="mb-8 flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-white/40">Stats</h2>
            <button type="button" onClick={onClose} className="text-gray-500 transition-colors hover:text-white">
              <X className="h-5 w-5" />
            </button>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 opacity-50">
              <Loader2 className="mb-4 h-6 w-6 animate-spin" />
              <p className="text-[10px] font-bold uppercase tracking-widest">Loading stats</p>
            </div>
          ) : error ? (
            <p className="text-xs font-bold uppercase tracking-wide text-red-400">{error}</p>
          ) : stats ? (
            <div className="space-y-8">
              <div className="grid grid-cols-2 gap-4">
                <div className={statCardClass}>
                  <p className={labelClass}>Total Games</p>
                  <p className="text-2xl font-bold text-white">{stats.totalGames}</p>
                </div>
                <div className={statCardClass}>
                  <p className={labelClass}>Average Rating</p>
                  <p className="text-2xl font-bold text-white">{formatRating(stats.averageRating)}</p>
                </div>
                <div className={statCardClass}>
                  <p className={labelClass}>Rated</p>
                  <p className="text-2xl font-bold text-white">{stats.ratedCount}</p>
                </div>
                <div className={statCardClass}>
                  <p className={labelClass}>With Notes</p>
                  <p className="text-2xl font-bold text-white">{stats.withNotesCount}</p>
                </div>
              </div>

              <div>
                <p className={labelClass}>By Status</p>
                <div className="space-y-4">
                  {STATUS_OPTIONS.map(({ value, label }) => {
                    const count = stats.byStatus[value];
                    const pct = stats.totalGames > 0 ? (count / stats.totalGames) * 100 : 0;
                    return (
                      <div key={value}>
                        <div className="mb-1.5 flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                            {label}
                          </span>
                          <span className="text-sm font-bold text-white">{count}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
                          <div
                            className="h-full rounded-full bg-white/40 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {(stats.topRated || stats.bottomRated) && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {stats.topRated && (
                    <div>
                      <p className={labelClass}>Top Rated</p>
                      <div className="rounded-xl border border-white/5 bg-white/[0.02] py-3 px-4">
                        <p className="truncate text-sm font-bold text-white">{stats.topRated.title}</p>
                        <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-gray-500">
                          {stats.topRated.rating} / 10
                        </p>
                      </div>
                    </div>
                  )}
                  {stats.bottomRated && (
                    <div>
                      <p className={labelClass}>Bottom Rated</p>
                      <div className="rounded-xl border border-white/5 bg-white/[0.02] py-3 px-4">
                        <p className="truncate text-sm font-bold text-white">{stats.bottomRated.title}</p>
                        <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-gray-500">
                          {stats.bottomRated.rating} / 10
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </motion.div>
    </div>
  );
}
