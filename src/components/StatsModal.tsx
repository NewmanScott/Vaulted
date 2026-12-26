import { VaultedClientError } from "../lib/vaultedClient";
import { useState, useEffect } from "react";
import { Loader2 } from "lucide-react";
import { CollectionStats } from "../types";
import { STATUS_OPTIONS } from "../lib/gameStatus";
import { FormError, Modal, ModalCloseButton, ModalTitle } from "./Modal";

interface StatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Rejects with a user-facing message when Stats can't be loaded. */
  onLoad: () => Promise<CollectionStats>;
}

const statLabelClass = "text-xs font-medium text-subtle";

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
      .catch((err) => {
        setError(err instanceof VaultedClientError ? err.message : "Your stats couldn't be loaded. Try again.");
      })
      .finally(() => setLoading(false));
  }, [isOpen, onLoad]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="max-h-[90vh] max-w-lg">
      <div className="max-h-[90vh] overflow-y-auto p-6 sm:p-8">
        <div className="mb-6 flex items-center justify-between gap-4">
          <ModalTitle className="text-base font-semibold normal-case tracking-normal text-ink">Stats</ModalTitle>
          <ModalCloseButton onClose={onClose} />
        </div>
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-subtle" role="status">
            <Loader2 className="size-6 animate-spin" aria-hidden />
            <p className="text-xs">Loading stats</p>
          </div>
        ) : error ? (
          <FormError>{error}</FormError>
        ) : stats ? (
          <div className="space-y-7">
            <dl className="grid grid-cols-2 gap-3">
              {[
                ["Total Games", stats.totalGames],
                ["Average Rating", formatAverage(stats.averageRating)],
                ["Rated", stats.ratedCount],
                ["With Notes", stats.withNotesCount],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-white/[0.03] px-4 py-3.5 ring-1 ring-inset ring-white/5">
                  <dt className={statLabelClass}>{label}</dt>
                  <dd className="mt-1 text-xl font-semibold tabular-nums text-ink">{value}</dd>
                </div>
              ))}
            </dl>
            <div>
              <p className="mb-3 text-xs font-medium text-subtle">By Status</p>
              <dl className="space-y-3">
                {STATUS_OPTIONS.map(({ value, label }) => {
                  const count = stats.byStatus[value];
                  const pct = stats.totalGames > 0 ? (count / stats.totalGames) * 100 : 0;
                  return (
                    <div key={value} className="grid grid-cols-[5.5rem_1fr] items-center gap-3">
                      <dt className="text-[13px] text-muted">{label}</dt>
                      <dd className="flex items-center gap-3">
                        <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/5" aria-hidden>
                          <div className="h-full rounded-full bg-white/60" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="w-8 text-right text-[13px] font-semibold tabular-nums text-ink">{count}</span>
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>
            {(stats.topRated || stats.bottomRated) && (
              <dl className="divide-y divide-white/5 rounded-lg ring-1 ring-inset ring-white/5">
                {(
                  [
                    ["Top Rated", stats.topRated],
                    ["Bottom Rated", stats.bottomRated],
                  ] as const
                ).map(([label, game]) =>
                  game ? (
                    <div key={label} className="flex items-center justify-between gap-4 px-4 py-3">
                      <dt className={statLabelClass}>{label}</dt>
                      <dd className="flex min-w-0 items-baseline gap-3">
                        <p className="truncate text-[13px] font-semibold text-ink" title={game.title}>
                          {game.title}
                        </p>
                        <p className="shrink-0 text-xs tabular-nums text-muted">{game.rating} / 10</p>
                      </dd>
                    </div>
                  ) : null,
                )}
              </dl>
            )}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
