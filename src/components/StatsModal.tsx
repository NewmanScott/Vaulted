import { VaultedClientError } from "../lib/vaultedClient";
import { useId, useState, useEffect, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import type { BreakdownRow, CollectionStats } from "../types";
import { STATUS_OPTIONS } from "../lib/gameStatus";
import { FormError, Modal, ModalCloseButton, ModalTitle, secondaryButtonClass } from "./Modal";

interface StatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Rejects with a user-facing message when Stats can't be loaded. */
  onLoad: () => Promise<CollectionStats>;
  onYearInReviewClick: () => void;
}

const statLabelClass = "text-xs font-medium text-subtle";

function formatAverage(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${value.toFixed(1)} / 10`;
}

/** One headline figure. Goes in a <dl>. */
export function StatTile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-lg bg-white/[0.03] px-4 py-3.5 ring-1 ring-inset ring-white/5">
      <dt className={statLabelClass}>{label}</dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums text-ink">{children}</dd>
    </div>
  );
}

/** A count with a bar showing its share of `max`. Goes in a <dl>. */
export function CountRow({ label, count, max }: { label: string; count: number; max: number }) {
  const pct = max > 0 ? (count / max) * 100 : 0;
  return (
    <div className="grid grid-cols-[5.5rem_1fr] items-center gap-3">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="flex items-center gap-3">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/5" aria-hidden>
          <div className="h-full rounded-full bg-white/60" style={{ width: `${pct}%` }} />
        </div>
        <span className="w-8 text-right text-[13px] font-semibold tabular-nums text-ink">{count}</span>
      </dd>
    </div>
  );
}

const TOP_ROWS = 5;

interface BreakdownProps {
  name: "Platform" | "Genre";
  rows: BreakdownRow[];
  /** What the player needs to know to read the counts. */
  note?: string;
}

/** Games and Rating average for each Platform or Genre: the top few, then the rest on request. */
function Breakdown({ name, rows, note }: BreakdownProps) {
  const [showAll, setShowAll] = useState(false);
  const noteId = useId();
  if (rows.length === 0) return null;

  const named = rows.filter((row) => row.id !== null);
  const shown = showAll ? rows : rows.filter((row) => row.id === null || named.indexOf(row) < TOP_ROWS);

  return (
    <div>
      <table className="w-full text-[13px]" aria-describedby={note && noteId}>
        <caption className="mb-2 text-left text-xs font-medium text-subtle">By {name}</caption>
        <thead>
          <tr className="text-xs text-subtle">
            <th scope="col" className="py-1 text-left font-medium">{name}</th>
            <th scope="col" className="py-1 pl-3 text-right font-medium">Games</th>
            <th scope="col" className="py-1 pl-3 text-right font-medium">Average Rating</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {shown.map((row) => (
            <tr key={row.id}>
              <th scope="row" className="py-2 text-left font-normal text-muted">{row.name}</th>
              <td className="py-2 pl-3 text-right font-semibold tabular-nums text-ink">{row.count}</td>
              <td className="whitespace-nowrap py-2 pl-3 text-right tabular-nums text-muted">
                {row.averageRating !== null && formatAverage(row.averageRating)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {note && (
        <p id={noteId} className="mt-2 text-xs text-subtle">
          {note}
        </p>
      )}
      {named.length > TOP_ROWS && (
        <button type="button" onClick={() => setShowAll(!showAll)} className={`${secondaryButtonClass} mt-3 w-full`}>
          {showAll ? `Show fewer ${name}s` : `Show all ${named.length} ${name}s`}
        </button>
      )}
    </div>
  );
}

export function StatsModal({ isOpen, onClose, onLoad, onYearInReviewClick }: StatsModalProps) {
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
              <StatTile label="Total Games">{stats.totalGames}</StatTile>
              <StatTile label="Average Rating">{formatAverage(stats.averageRating)}</StatTile>
              <StatTile label="Rated">{stats.ratedCount}</StatTile>
              <StatTile label="With Notes">{stats.withNotesCount}</StatTile>
            </dl>
            <div>
              <p className="mb-3 text-xs font-medium text-subtle">By Status</p>
              <dl className="space-y-3">
                {STATUS_OPTIONS.map(({ value, label }) => (
                  <CountRow key={value} label={label} count={stats.byStatus[value]} max={stats.totalGames} />
                ))}
              </dl>
            </div>
            <Breakdown name="Platform" rows={stats.byPlatform} />
            <Breakdown
              name="Genre"
              rows={stats.byGenre}
              note="A Game with several Genres counts once in each, so these can add up to more than your total."
            />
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
            <button type="button" onClick={onYearInReviewClick} className={`${secondaryButtonClass} w-full`}>
              Year in review
            </button>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
