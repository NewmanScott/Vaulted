import { useId, useRef, useState, useEffect, type ReactNode } from "react";
import { Plus } from "lucide-react";
import type { BreakdownRow, CollectionStats, GameStatus, MonthCounts, TimedGame, WaitingGame, YearInReview } from "../types";
import type { CollectionViewState } from "../lib/collectionView";
import { getHighResCoverUrl } from "../lib/coverUrl";
import { formatRating } from "../lib/format";
import { formatDuration, formatWait } from "../lib/gameDates";
import { STATUS_COLORS, STATUS_OPTIONS } from "../lib/gameStatus";
import { getRatingColor } from "../lib/rating";
import { cn } from "../lib/utils";
import { vaulted, VaultedClientError } from "../lib/vaultedClient";
import { primaryButtonClass, secondaryButtonClass } from "./controlStyles";
import { NavSelect } from "./NavSelect";
import { NoCover } from "./NoCover";
import { BackToCollection, PageMessage } from "./PageParts";
import { StatusDot } from "./StatusMenu";
import { TitleLink } from "./TitleLink";

interface StatsPageProps {
  isLoggedIn: boolean;
  /** Not shown: Stats load again each time it changes. */
  view: Pick<CollectionViewState, "games" | "error">;
  /** Removed Games the server may still hold, which must not show as waiting. */
  hiddenIds: ReadonlySet<string>;
  onAddClick: () => void;
}

const statLabelClass = "text-xs font-medium text-muted";

function formatAverage(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${value.toFixed(1)} / 10`;
}

/** One part of the page, under a hairline. Its column on the board sets the side padding. */
const sectionClass = "space-y-4 border-t border-line py-6";
const sectionHeadingClass = "text-base font-semibold text-ink";

interface FigureProps {
  label: string;
  /** Goes under the figure: how to read it, or the Game it is about. */
  note?: ReactNode;
  children: ReactNode;
}

/** One figure with its label. Goes in a <dl>. */
function Figure({ label, note, children }: FigureProps) {
  return (
    <div className="min-w-0">
      <dt className={statLabelClass}>{label}</dt>
      <dd className="text-xl font-semibold text-ink">{children}</dd>
      {note && <dd className="text-xs text-muted">{note}</dd>}
    </div>
  );
}

interface CountBarProps {
  count: number;
  max: number;
}

/** A count with a bar showing its share of `max`. */
function CountBar({ count, max }: CountBarProps) {
  const pct = max > 0 ? (count / max) * 100 : 0;
  return (
    <div className="flex items-center gap-3">
      <div className="h-1 flex-1 overflow-hidden rounded-full bg-line" aria-hidden>
        <div className="h-full rounded-full bg-control" style={{ width: `${pct}%` }} />
      </div>
      <span className="w-8 text-right text-xs font-semibold text-ink">{count}</span>
    </div>
  );
}

/** One bar split by Status, with each Status and its count under it. */
export function StatusSplit({ byStatus, listClassName }: { byStatus: Record<GameStatus, number>; listClassName?: string }) {
  return (
    <>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {STATUS_OPTIONS.filter(({ value }) => byStatus[value] > 0).map(({ value }) => (
          <div key={value} className={cn("min-w-1 basis-0", STATUS_COLORS[value])} style={{ flexGrow: byStatus[value] }} />
        ))}
      </div>
      <dl className={cn("mt-3 flex flex-wrap gap-x-6 gap-y-2 text-xs", listClassName)}>
        {STATUS_OPTIONS.map(({ value, label }) => (
          <div key={value} className="flex items-center justify-between gap-2">
            <dt className="flex items-center gap-2 text-muted">
              <StatusDot status={value} />
              {label}
            </dt>
            <dd className="font-semibold text-ink">{byStatus[value]}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

const TOP_ROWS = 5;

/** With fewer, one Rating could put a Platform or Genre first by average. */
const MIN_RATINGS_TO_LEAD = 3;

const BREAKDOWN_ORDERS = [
  { value: "count", label: "Most Games" },
  { value: "rating", label: "Highest average Rating" },
];

const hasFewRatings = (row: BreakdownRow) => row.ratedCount < MIN_RATINGS_TO_LEAD;

/** Highest average first, then those with few Ratings in the same way, then Not set. Ties keep their order. */
function byHighestAverage(rows: BreakdownRow[]): BreakdownRow[] {
  return [...rows].sort(
    (a, b) =>
      Number(a.id === null) - Number(b.id === null) ||
      Number(hasFewRatings(a)) - Number(hasFewRatings(b)) ||
      (b.averageRating ?? -1) - (a.averageRating ?? -1)
  );
}

interface BreakdownProps {
  name: "Platform" | "Genre";
  /** Most Games first, with Not set last. */
  rows: BreakdownRow[];
  /** What the player needs to know to read the counts. */
  note?: string;
}

/** Games and Rating average for each Platform or Genre: the top few, then the rest on request. */
function Breakdown({ name, rows, note }: BreakdownProps) {
  const [showAll, setShowAll] = useState(false);
  const [order, setOrder] = useState("count");
  const id = useId();
  if (rows.length === 0) return null;

  const ordered = order === "rating" ? byHighestAverage(rows) : rows;
  const named = ordered.filter((row) => row.id !== null);
  const shown = showAll ? ordered : ordered.filter((row) => row.id === null || named.indexOf(row) < TOP_ROWS);
  const max = Math.max(...rows.map((row) => row.count));
  const notes = [
    note,
    order === "rating" &&
      named.some(hasFewRatings) &&
      `${name}s with fewer than ${MIN_RATINGS_TO_LEAD} rated Games come last.`,
  ].filter(Boolean);

  return (
    <section aria-labelledby={`${id}-name`} className={sectionClass}>
      <div className="mb-2 flex items-center justify-between gap-4">
        <h3 id={`${id}-name`} className={sectionHeadingClass}>
          {name}s
        </h3>
        {named.length > 1 && (
          <NavSelect
            ariaLabel={`Order ${name}s by`}
            value={order}
            onChange={setOrder}
            options={BREAKDOWN_ORDERS}
            className="w-56"
          />
        )}
      </div>
      <table
        className="w-full table-fixed text-xs"
        aria-labelledby={`${id}-name`}
        aria-describedby={notes.length > 0 ? `${id}-notes` : undefined}
      >
        <thead>
          <tr className="align-bottom text-muted">
            <th scope="col" className="w-[35%] py-1 text-left font-medium">{name}</th>
            <th scope="col" className="py-1 pl-3 text-right font-medium">Games</th>
            <th scope="col" className="w-20 py-1 pl-3 text-right font-medium sm:w-32">Average Rating</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {shown.map((row) => (
            <tr key={row.id}>
              <th scope="row" className="break-words py-2 text-left font-normal text-muted">{row.name}</th>
              <td className="py-2 pl-3">
                <CountBar count={row.count} max={max} />
              </td>
              <td className="whitespace-nowrap py-2 text-right">
                {row.averageRating !== null && (
                  <span
                    className="inline-block rounded-sm px-1.5 py-0.5 font-semibold text-ink"
                    style={{ backgroundColor: getRatingColor(row.averageRating) }}
                  >
                    {formatAverage(row.averageRating)}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {notes.length > 0 && (
        <p id={`${id}-notes`} className="text-xs text-muted">
          {notes.join(" ")}
        </p>
      )}
      {named.length > TOP_ROWS && (
        <button type="button" onClick={() => setShowAll(!showAll)} className={cn(secondaryButtonClass, "w-full")}>
          {showAll ? `Show fewer ${name}s` : `Show all ${named.length} ${name}s`}
        </button>
      )}
    </section>
  );
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** The name of a month written YYYY-MM. */
const monthName = (month: string) => MONTHS[Number(month.slice(5)) - 1];

/** A month under a graph: three letters from 640px, and one where it is narrow, on a phone and on the board. */
function MonthTick({ month }: { month: string }) {
  return (
    <>
      <span className="sm:max-lg:hidden" aria-hidden>
        {month[0]}
      </span>
      <span className="max-sm:hidden lg:hidden" aria-hidden>
        {month.slice(0, 3)}
      </span>
    </>
  );
}

interface ColumnProps {
  count: number;
  max: number;
  barClassName: string;
  /** The bar's fill, when it isn't a theme color set by `barClassName`. */
  barColor?: string;
  /** What the column counts, shown under it. */
  children: ReactNode;
}

/** A count on top of a column showing its share of `max`. Goes in a <dl>. */
function Column({ count, max, barClassName, barColor, children }: ColumnProps) {
  return (
    <div className="flex min-w-0 flex-col-reverse text-center text-xs">
      <dt className="mt-1.5 text-muted">{children}</dt>
      <dd className="flex h-32 flex-col items-center justify-end border-b border-line">
        <span className={count > 0 ? "font-semibold text-ink" : "text-muted"}>{count}</span>
        <div
          className={cn("mt-1 w-4 rounded-t-sm sm:w-6", barClassName)}
          style={{ height: `${(count / max) * 6}rem`, backgroundColor: barColor }}
          aria-hidden
        />
      </dd>
    </div>
  );
}

/** A column for each month. */
function MonthColumns({ counts }: { counts: number[] }) {
  const max = Math.max(...counts);
  return (
    <dl className="grid grid-cols-12">
      {MONTHS.map((month, i) => (
        <Column key={month} count={counts[i]} max={max} barClassName="bg-control lg:w-4">
          <span className="sr-only">{month}</span>
          <MonthTick month={month} />
        </Column>
      ))}
    </dl>
  );
}

/** A column for each decade the player's Games were released in. */
function ReleaseDecades({ stats: { byDecade, noReleaseYearCount } }: { stats: CollectionStats }) {
  const max = Math.max(...byDecade.map(({ count }) => count));
  return (
    <section aria-labelledby="release-decades" className={sectionClass}>
      <h3 id="release-decades" className={sectionHeadingClass}>
        Release decades
      </h3>
      {byDecade.length > 0 && (
        <dl className="grid" style={{ gridTemplateColumns: `repeat(${byDecade.length}, minmax(0, 4rem))` }}>
          {byDecade.map(({ decade, count }) => (
            <Column key={decade} count={count} max={max} barClassName="bg-control">
              <span className="max-sm:sr-only lg:sr-only">{decade}s</span>
              <span className="sm:max-lg:hidden" aria-hidden>
                {String(decade).slice(2)}s
              </span>
            </Column>
          ))}
        </dl>
      )}
      {noReleaseYearCount > 0 && (
        <p className="text-xs text-muted">
          {noReleaseYearCount === 1
            ? "1 Game has no release year, so it isn't counted."
            : `${noReleaseYearCount} Games have no release year, so they aren't counted.`}
        </p>
      )}
    </section>
  );
}

/** Below this, the columns would say little about how a player rates. */
const MIN_RATINGS_FOR_COLUMNS = 5;

/** How many Games have each Rating, and the highest- and lowest-rated. */
function YourRatings({ stats }: { stats: CollectionStats }) {
  const { byRating, ratedCount, unratedCount, averageRating, topRated, bottomRated } = stats;
  const max = Math.max(...byRating);
  return (
    <section aria-labelledby="your-ratings" className={sectionClass}>
      <h3 id="your-ratings" className={sectionHeadingClass}>
        Your Ratings
      </h3>
      <div>
        {ratedCount < MIN_RATINGS_FOR_COLUMNS ? (
          <>
            <p className="text-sm font-semibold text-ink">Not enough Ratings to show yet</p>
            <p className="mt-1 text-sm text-muted">
              Rate at least {MIN_RATINGS_FOR_COLUMNS} Games to see how your Ratings are spread. You've rated {ratedCount}{" "}
              so far.
            </p>
          </>
        ) : (
          <>
            <p className="mb-3 text-xs text-muted">
              {formatAverage(averageRating)} on average, from {ratedCount} rated Games
            </p>
            <dl className="grid grid-cols-11">
              {byRating.map((count, rating) => (
                <Column
                  key={rating}
                  count={count}
                  max={max}
                  barClassName="ring-1 ring-inset ring-edge"
                  barColor={getRatingColor(rating)}
                >
                  <span className="sr-only">Rating </span>
                  <span
                    className="mx-0.5 block rounded-sm py-0.5 font-semibold text-ink"
                    style={{ backgroundColor: getRatingColor(rating) }}
                  >
                    {rating}
                  </span>
                </Column>
              ))}
            </dl>
          </>
        )}
      </div>
      {unratedCount > 0 && (
        <p className="text-xs text-muted">
          {unratedCount === 1
            ? "1 Game is not rated, so it isn't counted."
            : `${unratedCount} Games are not rated, so they aren't counted.`}
        </p>
      )}
      {(topRated || bottomRated) && (
        <dl className="divide-y divide-line">
          {(
            [
              ["Top Rated", topRated],
              ["Bottom Rated", bottomRated],
            ] as const
          ).map(([label, game]) =>
            game ? (
              <div key={label} className="flex items-baseline justify-between gap-4 py-2.5">
                <dt className={cn(statLabelClass, "shrink-0")}>{label}</dt>
                <dd className="flex min-w-0 items-baseline gap-3">
                  <p className="min-w-0 text-right text-sm font-semibold text-ink wrap-anywhere">{game.title}</p>
                  <p className="shrink-0 text-xs text-muted">{formatRating(game.rating)}</p>
                </dd>
              </div>
            ) : null,
          )}
        </dl>
      )}
    </section>
  );
}

/** Says how many Complete Games a graph by Finished date leaves out, if any. */
function UndatedNote({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <p className="text-xs text-muted">
      {count === 1
        ? "1 Complete Game has no Finished date, so it isn't counted as finished."
        : `${count} Complete Games have no Finished date, so they aren't counted as finished.`}
    </p>
  );
}

/** How long one Game took, with a link to its title's page. Goes in a <dl>. */
function TimedGameFigure({ label, game }: { label: string; game: TimedGame }) {
  return (
    <Figure
      label={label}
      note={
        // At least 44px tall to tap, without moving what is around it as much.
        <TitleLink igdbId={game.igdbId} className="-mb-3 -mt-2 block py-3.25 wrap-anywhere hover:underline">
          {game.title}
        </TitleLink>
      }
    >
      {formatDuration(game.days, "day")}
    </Figure>
  );
}

/** The player's Year in review. It loads by itself, so the rest of the page shows without it. */
function YourYear({ view }: Pick<StatsPageProps, "view">) {
  const [review, setReview] = useState<YearInReview | null>(null);
  const [year, setYear] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const sectionRef = useRef<HTMLElement>(null);

  // Again after every change to a Game, as the page's own Stats do.
  useEffect(() => {
    let stale = false;
    vaulted.games.yearInReview().then(
      (loaded) => {
        if (stale) return;
        setReview(loaded);
        setError(null);
      },
      (err) =>
        !stale &&
        setError(err instanceof VaultedClientError ? err.message : "Your Year in review couldn't be loaded. Try again.")
    );
    return () => {
      stale = true;
    };
  }, [attempt, view.games, view.error]);

  const retry = () => {
    setReview(null);
    setError(null);
    setAttempt((n) => n + 1);
    // The button goes away, and focus with it.
    sectionRef.current?.focus();
  };

  // Newest first, so the most recent year shows until the player picks one.
  const summary = review?.years.find((candidate) => candidate.year === year) ?? review?.years[0];

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      aria-labelledby="your-year"
      className={cn(sectionClass, "outline-none")}
    >
      <div className={cn("flex items-center justify-between gap-4", !review && !error && "min-h-11")}>
        <h3 id="your-year" className={sectionHeadingClass}>
          Your year
        </h3>
        {!error && review && summary && (
          <NavSelect
            ariaLabel="Year"
            value={summary.year}
            onChange={setYear}
            options={review.years.map(({ year }) => ({ value: year, label: year }))}
            className="w-28"
          />
        )}
      </div>
      <p role="status" className="sr-only">
        {!review && !error && "Loading your year…"}
      </p>
      {error ? (
        <div role="alert">
          <p className="text-sm font-semibold text-ink">Your year couldn't be loaded</p>
          <p className="mt-1 text-sm text-muted">{error}</p>
          <button type="button" onClick={retry} className={cn(secondaryButtonClass, "mt-4")}>
            Try again
          </button>
        </div>
      ) : !review ? (
        <div className="h-144 animate-pulse rounded-lg bg-surface" aria-hidden />
      ) : (
        <>
          {summary ? (
            <>
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-2">
                <Figure label="Finished">{summary.total}</Figure>
                {summary.averageDays !== null && (
                  <Figure label="Average time to finish">{formatDuration(summary.averageDays, "day")}</Figure>
                )}
                {summary.fastest && (
                  <TimedGameFigure label={summary.slowest ? "Fastest" : "Only Game timed"} game={summary.fastest} />
                )}
                {summary.slowest && <TimedGameFigure label="Slowest" game={summary.slowest} />}
              </dl>
              <div>
                <h4 className={cn(statLabelClass, "mb-3")}>Finished by month</h4>
                <MonthColumns counts={summary.byMonth} />
              </div>
              {summary.topRated.length > 0 && (
                <div>
                  <h4 className={statLabelClass}>Top Rated</h4>
                  <ol className="divide-y divide-line">
                    {summary.topRated.map(({ title, rating }, i) => (
                      <li key={i} className="flex items-baseline justify-between gap-4 py-2.5">
                        <span className="min-w-0 text-sm font-semibold text-ink wrap-anywhere">{title}</span>
                        <span className="shrink-0 text-xs text-muted">{formatRating(rating)}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </>
          ) : (
            <div>
              <p className="text-sm font-semibold text-ink">No finished Games to show yet</p>
              <p className="mt-1 text-sm text-muted">
                Change a Game to Complete when you finish it, or add a Finished date to a Complete Game in Edit Game.
              </p>
            </div>
          )}
          <UndatedNote count={review.undatedCount} />
        </>
      )}
    </section>
  );
}

const PLOT_HEIGHT = 128;
const LABEL_HEIGHT = 20;

/** The graph's two lines. Finished is dashed and drawn last, so Added still shows where they meet. */
const MONTH_LINES = [
  { key: "added", label: "Added", className: "stroke-muted", dash: undefined },
  { key: "finished", label: "Finished", className: "stroke-ink", dash: "6 4" },
] as const;

/** Games added and finished in each month, as two lines on one scale from 0. The table beside it has the numbers. */
function MonthLines({ months }: { months: MonthCounts[] }) {
  const max = Math.max(...months.flatMap(({ added, finished }) => [added, finished]));
  const last = months[months.length - 1];
  const middle = PLOT_HEIGHT * (1 - (last.added + last.finished) / 2 / max);
  // Each label is centered on the end of its line, or as near as the two fit without touching.
  const gap = Math.max(LABEL_HEIGHT, (PLOT_HEIGHT * Math.abs(last.added - last.finished)) / max) / 2;
  const center = Math.min(Math.max(middle, gap), PLOT_HEIGHT - gap);
  const addedOnTop = last.added >= last.finished;

  return (
    <div className="grid grid-cols-[auto_1fr_auto] gap-x-2 text-xs text-muted lg:grid-cols-[auto_1fr]" aria-hidden>
      <div className="flex flex-col justify-between text-right">
        <span className="-mt-2.5">{max}</span>
        <span className="-mb-2.5">0</span>
      </div>
      {/* One unit across is a month and one unit down is a Game, stretched to fit. */}
      <svg
        viewBox={`0 0 12 ${max}`}
        preserveAspectRatio="none"
        className="w-full overflow-visible border-y border-line"
        style={{ height: PLOT_HEIGHT }}
      >
        {MONTH_LINES.map(({ key, className, dash }) => (
          <polyline
            key={key}
            points={months.map((month, i) => `${i + 0.5},${max - month[key]}`).join(" ")}
            className={cn("fill-none", className)}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeDasharray={dash}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      {/* On the board the plot needs the full width, so the names are in a row above it. */}
      <div className="relative w-20 lg:col-span-full lg:row-start-1 lg:mb-4 lg:flex lg:w-auto lg:gap-4">
        {MONTH_LINES.map(({ key, label, className, dash }) => (
          <span
            key={key}
            className="absolute flex -translate-y-1/2 items-center gap-1.5 lg:static lg:translate-y-0"
            style={{ top: center + ((key === "added") === addedOnTop ? -gap : gap) }}
          >
            <svg width="16" height="2">
              <line x2="16" y1="1" y2="1" className={className} strokeWidth={2} strokeDasharray={dash} />
            </svg>
            {label}
          </span>
        ))}
      </div>
      <div className="col-start-2 mt-3 grid grid-cols-12 text-center">
        {months.map(({ month }) => (
          <span key={month}>
            <MonthTick month={monthName(month)} />
          </span>
        ))}
      </div>
    </div>
  );
}

/** The Backlog Games added the longest ago, each a link to its title's page. */
function WaitingLongest({ games }: { games: WaitingGame[] }) {
  return (
    <section aria-labelledby="waiting-longest" className={sectionClass}>
      <h3 id="waiting-longest" className={sectionHeadingClass}>
        Waiting longest
      </h3>
      {games.length === 0 ? (
        <div>
          <p className="text-sm font-semibold text-ink">Your Backlog is empty</p>
          <p className="mt-1 text-sm text-muted">Add a Game you want to play and mark it Backlog.</p>
        </div>
      ) : (
        <ol className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
          {games.map(({ igdbId, title, coverUrl, addedAt }) => (
            <li key={igdbId} className="min-w-0">
              <TitleLink igdbId={igdbId} className="group flex items-center gap-4 rounded-lg">
                <div className="aspect-[3/4] w-16 shrink-0 overflow-hidden rounded-lg bg-surface">
                  {coverUrl ? (
                    <img
                      src={getHighResCoverUrl(coverUrl)!}
                      alt=""
                      width={64}
                      height={85}
                      loading="lazy"
                      className="h-full w-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <NoCover />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink wrap-anywhere group-hover:underline">{title}</p>
                  <p className="mt-1 text-xs text-muted">{formatWait(addedAt)}</p>
                </div>
              </TitleLink>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** Whether the player finishes Games as fast as they add them. */
function AddedAndFinished({ stats: { byMonth, undatedCount } }: { stats: CollectionStats }) {
  const added = byMonth.reduce((sum, month) => sum + month.added, 0);
  const finished = byMonth.reduce((sum, month) => sum + month.finished, 0);
  return (
    <section aria-labelledby="added-and-finished" className={sectionClass}>
      <h3 id="added-and-finished" className={sectionHeadingClass}>
        Added and finished
      </h3>
      {added + finished === 0 ? (
        <div>
          <p className="text-sm font-semibold text-ink">Nothing added or finished in the last 12 months</p>
          <p className="mt-1 text-sm text-muted">
            Add a Game, change one to Complete when you finish it, or add a Finished date to a Complete Game in Edit Game.
          </p>
        </div>
      ) : (
        <>
          <p className="text-xs text-muted">
            Added {added}, finished {finished} in the last 12 months
          </p>
          <MonthLines months={byMonth} />
          <details className="text-xs">
            <summary className="w-fit cursor-pointer py-3 text-sm font-medium text-control transition-colors hover:text-ink">
              Show the numbers as a table
            </summary>
            <table className="w-full">
              <caption className="sr-only">Games added and finished by month</caption>
              <thead>
                <tr className="text-muted">
                  <th scope="col" className="py-1 text-left font-medium">Month</th>
                  <th scope="col" className="py-1 pl-3 text-right font-medium">Added</th>
                  <th scope="col" className="py-1 pl-3 text-right font-medium">Finished</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {byMonth.map((row) => (
                  <tr key={row.month}>
                    <th scope="row" className="py-2 text-left font-normal text-muted">
                      {monthName(row.month)} {row.month.slice(0, 4)}
                    </th>
                    <td className="py-2 pl-3 text-right font-semibold text-ink">{row.added}</td>
                    <td className="py-2 pl-3 text-right font-semibold text-ink">{row.finished}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
      <UndatedNote count={undatedCount} />
    </section>
  );
}

/** How big the Collection is, its split by Status, and the figures that sum it up. */
function YourCollection({ stats }: { stats: CollectionStats }) {
  return (
    <section aria-labelledby="your-collection" className={cn(sectionClass, "space-y-6")}>
      <div>
        <h2 id="your-collection" className={statLabelClass}>
          Your Collection
        </h2>
        <dl className="flex items-baseline gap-2 font-semibold text-ink">
          <dt className="sr-only">Total Games</dt>
          <dd className="text-5xl">{stats.totalGames}</dd>
          <dd className="text-xl" aria-hidden>
            {stats.totalGames === 1 ? "Game" : "Games"}
          </dd>
        </dl>
      </div>
      <div>
        <StatusSplit byStatus={stats.byStatus} listClassName="lg:grid" />
      </div>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-1 lg:border-t lg:border-line lg:pt-6">
        <Figure label="Average Rating">{formatAverage(stats.averageRating)}</Figure>
        <Figure label="Completion rate" note="Complete out of Complete and Dropped">
          {stats.completionRate === null ? "—" : `${stats.completionRate}%`}
        </Figure>
        <Figure label="Finished this year">{stats.finishedThisYear}</Figure>
      </dl>
    </section>
  );
}

/** Three columns divided by hairlines from 1024px, and one below that, in the same order. */
const boardClass =
  "border-b border-line lg:grid lg:grid-cols-[240px_minmax(0,1fr)_260px] lg:divide-x lg:divide-line xl:grid-cols-[300px_minmax(0,1fr)_300px]";
const leftColumnClass = "min-w-0 lg:*:pr-6";
const middleColumnClass = "min-w-0 lg:*:px-6";
const rightColumnClass = "min-w-0 lg:*:pl-6";

/** The page that sums up the player's Collection. */
export function StatsPage({ isLoggedIn, view, hiddenIds, onAddClick }: StatsPageProps) {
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
  // A removal and its Undo change only hiddenIds.
  useEffect(() => {
    if (!isLoggedIn) return;
    let stale = false;
    vaulted.games.stats({ exclude: hiddenIds }).then(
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
  }, [isLoggedIn, attempt, view.games, view.error, hiddenIds]);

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
        <div className={cn(boardClass, "animate-pulse")} aria-hidden>
          {[
            { className: leftColumnClass, heights: ["h-112", "h-52"] },
            { className: middleColumnClass, heights: ["h-88", "h-88", "h-96"] },
            { className: rightColumnClass, heights: ["h-80 sm:max-lg:h-32", "h-160", "h-80"] },
          ].map(({ className, heights }) => (
            <div key={className} className={className}>
              {heights.map((height, i) => (
                <div key={i} className={sectionClass}>
                  <div className={cn("rounded-lg bg-surface", height)} />
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : isEmpty ? (
        <PageMessage title="No Stats yet" hint="They sum up the Games in your Collection, so add one to start.">
          <button type="button" onClick={onAddClick} className={cn(primaryButtonClass, "mt-6")}>
            <Plus className="size-4" strokeWidth={2.75} aria-hidden />
            Add your first Game
          </button>
        </PageMessage>
      ) : (
        <article aria-label="Stats" className={cn(boardClass, "mb-12")}>
          <div className={leftColumnClass}>
            <YourCollection stats={stats} />
            <ReleaseDecades stats={stats} />
          </div>
          <div className={middleColumnClass}>
            <YourRatings stats={stats} />
            <Breakdown name="Platform" rows={stats.byPlatform} />
            <Breakdown
              name="Genre"
              rows={stats.byGenre}
              note="A Game with several Genres counts once in each, so these can add up to more than your total."
            />
          </div>
          <div className={rightColumnClass}>
            <WaitingLongest games={stats.waitingLongest} />
            <YourYear view={view} />
            <AddedAndFinished stats={stats} />
          </div>
        </article>
      )}
    </>
  );
}
