import { useId, useState, useEffect, type ReactNode } from "react";
import { Plus } from "lucide-react";
import type { BreakdownRow, CollectionStats, GameStatus } from "../types";
import type { CollectionViewState } from "../lib/collectionView";
import { STATUS_COLORS, STATUS_OPTIONS } from "../lib/gameStatus";
import { cn } from "../lib/utils";
import { vaulted, VaultedClientError } from "../lib/vaultedClient";
import { primaryButtonClass, secondaryButtonClass } from "./controlStyles";
import { BackToCollection, PageMessage } from "./PageParts";

interface StatsPageProps {
  isLoggedIn: boolean;
  /** Not shown: Stats load again each time it changes. */
  view: Pick<CollectionViewState, "games" | "error">;
  onAddClick: () => void;
  onYearInReviewClick: () => void;
}

const statLabelClass = "text-xs font-medium text-muted";

export function formatAverage(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${value.toFixed(1)} / 10`;
}

/** One headline figure. Goes in a <dl>. */
export function StatTile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-lg bg-surface px-4 py-3.5 ring-1 ring-inset ring-line">
      <dt className={statLabelClass}>{label}</dt>
      <dd className="mt-1 text-xl font-semibold text-ink">{children}</dd>
    </div>
  );
}

interface CountRowProps {
  label: string;
  count: number;
  max: number;
  /** The bar's fill, for a count that has a color of its own. */
  barClassName?: string;
}

/** A count with a bar showing its share of `max`. Goes in a <dl>. */
export function CountRow({ label, count, max, barClassName = "bg-control" }: CountRowProps) {
  const pct = max > 0 ? (count / max) * 100 : 0;
  return (
    <div className="grid grid-cols-[5.5rem_1fr] items-center gap-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="flex items-center gap-3">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-line" aria-hidden>
          <div className={cn("h-full rounded-full", barClassName)} style={{ width: `${pct}%` }} />
        </div>
        <span className="w-8 text-right text-xs font-semibold text-ink">{count}</span>
      </dd>
    </div>
  );
}

/** A count for each Status, in its own color, out of `total`. */
export function StatusBars({ byStatus, total }: { byStatus: Record<GameStatus, number>; total: number }) {
  return (
    <dl className="space-y-3">
      {STATUS_OPTIONS.map(({ value, label }) => (
        <CountRow key={value} label={label} count={byStatus[value]} max={total} barClassName={STATUS_COLORS[value]} />
      ))}
    </dl>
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
      <table className="w-full text-xs" aria-describedby={note && noteId}>
        <caption className="mb-2 text-left text-xs font-medium text-muted">By {name}</caption>
        <thead>
          <tr className="text-xs text-muted">
            <th scope="col" className="py-1 text-left font-medium">{name}</th>
            <th scope="col" className="py-1 pl-3 text-right font-medium">Games</th>
            <th scope="col" className="py-1 pl-3 text-right font-medium">Average Rating</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {shown.map((row) => (
            <tr key={row.id}>
              <th scope="row" className="py-2 text-left font-normal text-muted">{row.name}</th>
              <td className="py-2 pl-3 text-right font-semibold text-ink">{row.count}</td>
              <td className="whitespace-nowrap py-2 pl-3 text-right text-muted">
                {row.averageRating !== null && formatAverage(row.averageRating)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {note && (
        <p id={noteId} className="mt-2 text-xs text-muted">
          {note}
        </p>
      )}
      {named.length > TOP_ROWS && (
        <button type="button" onClick={() => setShowAll(!showAll)} className={cn(secondaryButtonClass, "mt-3 w-full")}>
          {showAll ? `Show fewer ${name}s` : `Show all ${named.length} ${name}s`}
        </button>
      )}
    </div>
  );
}

/** The page that sums up the player's Collection. */
export function StatsPage({ isLoggedIn, view, onAddClick, onYearInReviewClick }: StatsPageProps) {
  const [stats, setStats] = useState<CollectionStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    document.title = "Stats · Vaulted";
    return () => {
      document.title = "Vaulted";
    };
  }, []);

  // Again each time the Collection has loaded, or failed to, since that follows every change to a Game.
  useEffect(() => {
    if (!isLoggedIn) return;
    let stale = false;
    vaulted.games.stats().then(
      (loaded) => {
        if (stale) return;
        setStats(loaded);
        setError(null);
      },
      (err) => !stale && setError(err instanceof VaultedClientError ? err.message : "Your Stats couldn't be loaded. Try again.")
    );
    return () => {
      stale = true;
    };
  }, [isLoggedIn, attempt, view.games, view.error]);

  const retry = () => {
    setStats(null);
    setError(null);
    setAttempt((n) => n + 1);
    // The button goes away, and focus with it.
    document.querySelector<HTMLElement>("main")?.focus();
  };

  // Adding the first Game takes the empty page's button away, and focus with it, so focus moves to the page.
  const isEmpty = stats?.totalGames === 0;
  useEffect(() => {
    if (!isEmpty) return;
    return () => {
      if (document.activeElement === document.body) {
        document.querySelector<HTMLElement>("main")?.focus({ preventScroll: true });
      }
    };
  }, [isEmpty]);

  const loading = isLoggedIn && !stats && !error;

  return (
    <>
      <BackToCollection />
      <p role="status" className="sr-only">
        {loading && "Loading Stats…"}
      </p>

      {!isLoggedIn ? (
        <PageMessage title="Log in to see your Stats" hint="They open as soon as you log in." />
      ) : error ? (
        <PageMessage role="alert" title="Your Stats couldn't be loaded" hint={error}>
          <button type="button" onClick={retry} className={cn(secondaryButtonClass, "mt-6")}>
            Try again
          </button>
        </PageMessage>
      ) : !stats ? (
        <div className="animate-pulse space-y-8" aria-hidden>
          <div className="h-11 w-24 rounded-lg bg-surface" />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="h-20 rounded-lg bg-surface" />
            ))}
          </div>
          <div className="h-40 rounded-lg bg-surface" />
        </div>
      ) : isEmpty ? (
        <PageMessage title="No Stats yet" hint="They sum up the Games in your Collection, so add one to start.">
          <button type="button" onClick={onAddClick} className={cn(primaryButtonClass, "mt-6")}>
            <Plus className="size-4" strokeWidth={2.75} aria-hidden />
            Add your first Game
          </button>
        </PageMessage>
      ) : (
        <article aria-labelledby="stats" className="space-y-8 pb-12">
          <div className="flex items-center justify-between gap-4">
            <h2 id="stats" className="text-xl font-semibold text-ink">
              Stats
            </h2>
            <button type="button" onClick={onYearInReviewClick} className={secondaryButtonClass}>
              Year in review
            </button>
          </div>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="Total Games">{stats.totalGames}</StatTile>
            <StatTile label="Average Rating">{formatAverage(stats.averageRating)}</StatTile>
            <StatTile label="Rated">{stats.ratedCount}</StatTile>
            <StatTile label="With Notes">{stats.withNotesCount}</StatTile>
          </dl>
          <div className="grid gap-8 lg:grid-cols-2 lg:gap-x-10">
            <div>
              <h3 className="mb-3 text-xs font-medium text-muted">By Status</h3>
              <StatusBars byStatus={stats.byStatus} total={stats.totalGames} />
            </div>
            {(stats.topRated || stats.bottomRated) && (
              <dl className="min-w-0 self-start divide-y divide-line rounded-lg ring-1 ring-inset ring-line">
                {(
                  [
                    ["Top Rated", stats.topRated],
                    ["Bottom Rated", stats.bottomRated],
                  ] as const
                ).map(([label, game]) =>
                  game ? (
                    <div key={label} className="flex items-center justify-between gap-4 px-4 py-3">
                      <dt className={cn(statLabelClass, "shrink-0")}>{label}</dt>
                      <dd className="flex min-w-0 items-baseline gap-3">
                        <p className="truncate text-sm font-semibold text-ink" title={game.title}>
                          {game.title}
                        </p>
                        <p className="shrink-0 text-xs text-muted">{game.rating} / 10</p>
                      </dd>
                    </div>
                  ) : null,
                )}
              </dl>
            )}
            {/* Its own row, so the tables stay side by side when no Game is rated. */}
            <div className="grid gap-8 lg:col-span-2 lg:grid-cols-2 lg:gap-x-10">
              <Breakdown name="Platform" rows={stats.byPlatform} />
              <Breakdown
                name="Genre"
                rows={stats.byGenre}
                note="A Game with several Genres counts once in each, so these can add up to more than your total."
              />
            </div>
          </div>
        </article>
      )}
    </>
  );
}
