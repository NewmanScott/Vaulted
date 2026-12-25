import { useState, useEffect } from "react";
import { Loader2 } from "lucide-react";
import { CollectionStats } from "../types";
import { STATUS_OPTIONS } from "../lib/gameStatus";
import { FormError, Modal, ModalHeader, fieldLabelClass } from "./Modal";

interface StatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoad: () => Promise<CollectionStats>;
}

const statCardClass = "rounded-xl border border-white/5 bg-white/[0.02] px-4 py-4 text-center";

function formatAverage(value: number | null | undefined): string {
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
        if (err.response?.status === 404) {
          setError("The stats service isn't reachable. Restart the server and try again.");
        } else {
          setError(err.response?.data?.error || "Your stats couldn't be loaded. Try again.");
        }
      })
      .finally(() => setLoading(false));
  }, [isOpen, onLoad]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="max-h-[90vh] max-w-lg">
      <div className="max-h-[90vh] overflow-y-auto p-6 sm:p-10">
        <ModalHeader onClose={onClose}>Stats</ModalHeader>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-subtle" role="status">
            <Loader2 className="size-6 animate-spin" aria-hidden />
            <p className="text-xs">Loading stats</p>
          </div>
        ) : error ? (
          <FormError>{error}</FormError>
        ) : stats ? (
          <div className="space-y-8">
            <dl className="grid grid-cols-2 gap-3 sm:gap-4">
              {[
                ["Total Games", stats.totalGames],
                ["Average Rating", formatAverage(stats.averageRating)],
                ["Rated", stats.ratedCount],
                ["With Notes", stats.withNotesCount],
              ].map(([label, value]) => (
                <div key={label} className={statCardClass}>
                  <dt className={fieldLabelClass}>{label}</dt>
                  <dd>
                    <p className="text-2xl font-bold tabular-nums text-white">{value}</p>
                  </dd>
                </div>
              ))}
            </dl>

            <div>
              <p className={fieldLabelClass}>By Status</p>
              <div className="space-y-4">
                {STATUS_OPTIONS.map(({ value, label }) => {
                  const count = stats.byStatus[value];
                  const pct = stats.totalGames > 0 ? (count / stats.totalGames) * 100 : 0;
                  return (
                    <div key={value}>
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-muted">
                          {label}
                        </span>
                        <span className="text-sm font-bold tabular-nums text-white">{count}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/5" aria-hidden>
                        <div className="h-full rounded-full bg-white/50" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {(stats.topRated || stats.bottomRated) && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {(
                  [
                    ["Top Rated", stats.topRated],
                    ["Bottom Rated", stats.bottomRated],
                  ] as const
                ).map(([label, game]) =>
                  game ? (
                    <div key={label}>
                      <p className={fieldLabelClass}>{label}</p>
                      <div className="rounded-xl border border-white/5 bg-white/[0.02] px-4 py-3">
                        <p className="truncate text-sm font-bold text-white" title={game.title}>
                          {game.title}
                        </p>
                        <p className="mt-1 text-[10px] font-bold uppercase tracking-widest tabular-nums text-subtle">
                          {game.rating} / 10
                        </p>
                      </div>
                    </div>
                  ) : null,
                )}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
