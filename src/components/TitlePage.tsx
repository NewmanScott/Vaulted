import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { formatReleaseDate } from "../lib/gameDates";
import type { useTitlePage } from "../lib/useTitlePage";
import { cn } from "../lib/utils";
import { VaultedClientError } from "../lib/vaultedClient";
import type { Game, GameStatus, TitleDetails, TitlePreview, TitleTotals } from "../types";
import { fieldLabelClass, primaryButtonClass, quietButtonClass, secondaryButtonClass } from "./controlStyles";
import { Cover } from "./GameCard";
import { FormError } from "./Modal";
import { BackToCollection, PageMessage } from "./PageParts";
import { Screenshots } from "./Screenshots";
import { StatusSplit } from "./StatsPage";
import { StatusSelector } from "./StatusSelector";
import { TitleLink } from "./TitleLink";

interface TitlePageProps {
  page: ReturnType<typeof useTitlePage>;
  isLoggedIn: boolean;
  /** Whether the player's Game was removed and is in its Undo window. */
  isRemoved: boolean;
  onRetry: () => void;
  /** Rejects with a user-facing message when the title can't be added. */
  onAdd: (title: TitleDetails, status: GameStatus) => Promise<void>;
}

/** From 1024px, Tailwind's `lg`. What moves between columns then is rendered in its new place, so Tab and screen readers follow what is seen. */
const wideScreen = window.matchMedia("(min-width: 64rem)");
const onWideChange = (onChange: () => void) => {
  wideScreen.addEventListener("change", onChange);
  return () => wideScreen.removeEventListener("change", onChange);
};

const columnsClass =
  "grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-[15rem_minmax(0,1fr)] sm:gap-8 lg:grid-cols-[12.5rem_minmax(0,1fr)_16.25rem] xl:grid-cols-[15rem_minmax(0,1fr)_18.75rem] xl:gap-10";

const coverBoxClass = "aspect-[3/4] w-44 overflow-hidden rounded-lg bg-surface sm:w-full";

const sectionHeadingClass = "mb-3 text-base font-semibold text-ink";

/** What a Game keeps of its title, for when the Catalog can't say. */
function detailsFrom({ igdbId, title, coverUrl, releaseYear, genres, availablePlatforms }: Game): TitleDetails {
  return {
    igdbId,
    title,
    coverUrl,
    releaseYear,
    genres,
    platforms: availablePlatforms,
    releaseDate: null,
    developers: [],
    publishers: [],
    summary: null,
    screenshots: [],
  };
}

/** What the title is, cut to a few lines when it is long, with a button for the rest. */
function Summary({ text }: { text: string }) {
  const box = useRef<HTMLDivElement>(null);
  const paragraph = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [isLong, setIsLong] = useState(false);

  // How many lines it takes depends on the width, so a resize can change the answer.
  useLayoutEffect(() => {
    const el = paragraph.current;
    if (!el || expanded) return;
    const measure = () => setIsLong(el.scrollHeight > el.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, expanded]);

  const toggle = () => {
    flushSync(() => setExpanded(!expanded));
    // The text shrinks above the button, which can leave both off the top of the screen.
    if (expanded) box.current?.scrollIntoView({ block: "nearest" });
  };

  return (
    <div ref={box} className="mt-4 max-w-lg">
      {/* Its line breaks wait until it is open: blank lines would use up the few there are. */}
      <p
        ref={paragraph}
        className={cn("text-sm text-ink wrap-anywhere", expanded ? "whitespace-pre-line" : "line-clamp-3")}
      >
        {text}
      </p>
      {isLong && (
        <button type="button" onClick={toggle} className={cn(quietButtonClass, "-ml-3")}>
          {expanded ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
}

/** An Add, from the Status chosen to its answer. The page holds it, so it stays when the choices move to another column. */
function useAddTitle(onAdd: TitlePageProps["onAdd"]) {
  const [status, setStatus] = useState<GameStatus>("playing");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const add = async (details: TitleDetails) => {
    if (adding) return;
    setAdding(true);
    setError(null);
    try {
      await onAdd(details, status);
    } catch (err) {
      setError(err instanceof VaultedClientError ? err.message : `${details.title} wasn't added. Try again.`);
    } finally {
      setAdding(false);
    }
  };

  return { status, setStatus, adding, error, add };
}

type AddTitleProps = ReturnType<typeof useAddTitle> & { details: TitleDetails };

function AddTitle({ details, status, setStatus, adding, error, add }: AddTitleProps) {
  return (
    <div className="space-y-4">
      <div>
        <p className={fieldLabelClass}>Status</p>
        <StatusSelector
          label={`Status for ${details.title}`}
          value={status}
          onChange={setStatus}
          className="lg:grid lg:grid-cols-2"
        />
      </div>
      <button type="button" aria-disabled={adding} onClick={() => void add(details)} className={cn(primaryButtonClass, "lg:w-full")}>
        {adding ? "Adding…" : "Add to Collection"}
      </button>
      {error && <FormError>{error}</FormError>}
    </div>
  );
}

function Totals({ playerCount, byStatus, ratedCount, averageRating }: TitleTotals) {
  if (playerCount === 0) return <p className="text-sm text-muted">No player has this title yet.</p>;
  return (
    <div className="max-w-md space-y-4">
      {averageRating === null ? (
        <p className="text-sm text-muted">Not enough Ratings for an average yet: {ratedCount} so far.</p>
      ) : (
        <p className="text-xs text-muted">
          <span className="sr-only">Average Rating </span>
          <span className="text-5xl font-semibold text-ink">{averageRating.toFixed(1)}</span> out of 10, from {ratedCount} Ratings
        </p>
      )}
      <StatusSplit byStatus={byStatus} listClassName="grid grid-cols-2" />
    </div>
  );
}

function SimilarTitles({ titles }: { titles: TitlePreview[] }) {
  return (
    <section aria-labelledby="similar-titles" className="border-t border-line pt-6 lg:border-0 lg:pt-0">
      <h3 id="similar-titles" className={sectionHeadingClass}>
        Similar titles
      </h3>
      <ul className="grid grid-cols-3 gap-3 xl:grid-cols-6">
        {titles.map(({ igdbId, title, coverUrl }) => (
          <li key={igdbId} className="min-w-0">
            <TitleLink igdbId={igdbId} className="group block rounded-lg">
              <div className="aspect-[3/4] overflow-hidden rounded-lg bg-surface transition-[filter] group-hover:brightness-110">
                <Cover coverUrl={coverUrl} width={240} height={320} />
              </div>
              <p title={title} className="mt-2 line-clamp-2 text-sm font-semibold text-ink wrap-anywhere">
                {title}
              </p>
            </TitleLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The page of one Catalog title. It says the same to every player; only a title outside their Collection can be added. */
export function TitlePage({ page, isLoggedIn, isRemoved, onRetry, onAdd }: TitlePageProps) {
  const { title, owned, totals, similar } = page;
  const game = owned?.game ?? null;
  const inCollection = game !== null && !isRemoved;
  const loading = isLoggedIn && (!title || !owned);
  const details = loading ? null : (title?.details ?? (game && detailsFrom(game)));
  const name = details?.title;
  const isWide = useSyncExternalStore(onWideChange, () => wideScreen.matches);

  useEffect(() => {
    document.title = name ? `${name} · Vaulted` : "Vaulted";
    return () => {
      document.title = "Vaulted";
    };
  }, [name]);

  /** Adding the title takes the Add button away, and focus with it, so focus moves to the page. */
  const adding = useRef(false);
  const addAndFocus: TitlePageProps["onAdd"] = async (added, status) => {
    adding.current = true;
    await onAdd(added, status);
  };
  const addTitle = useAddTitle(addAndFocus);
  useEffect(() => {
    if (!adding.current || !inCollection) return;
    adding.current = false;
    if (document.activeElement === document.body) {
      document.querySelector<HTMLElement>("main")?.focus({ preventScroll: true });
    }
  }, [inCollection]);

  const released = details?.releaseDate ? formatReleaseDate(details.releaseDate) : details?.releaseYear;
  const facts = details
    ? [
        { label: details.developers.length > 1 ? "Developers" : "Developer", names: details.developers },
        { label: details.publishers.length > 1 ? "Publishers" : "Publisher", names: details.publishers },
        { label: "Genres", names: details.genres.map(({ name }) => name) },
        { label: "Available platforms", names: details.platforms.map(({ name }) => name) },
      ].filter(({ names }) => names.length > 0)
    : [];

  const retryButton = (
    <button type="button" onClick={onRetry} className={secondaryButtonClass}>
      Try again
    </button>
  );

  const factList = facts.length > 0 && (
    <dl className="space-y-4">
      {facts.map(({ label, names }) => (
        <div key={label}>
          <dt className={fieldLabelClass}>{label}</dt>
          <dd className="text-sm text-ink wrap-anywhere">{names.join(", ")}</dd>
        </div>
      ))}
    </dl>
  );

  const addSection = details && !inCollection && (
    <section aria-label="Your Collection" className="border-y border-line py-4 lg:border-0 lg:py-0">
      {owned?.error ? (
        <div className="space-y-4">
          <FormError>{owned.error}</FormError>
          {retryButton}
        </div>
      ) : game ? (
        <p className="text-sm text-muted">Removed from your Collection.</p>
      ) : (
        <AddTitle details={details} {...addTitle} />
      )}
    </section>
  );

  const totalsSection = totals && (
    <section aria-labelledby="all-players" className="border-t border-line pt-6 first:border-0 first:pt-0">
      <h3 id="all-players" className={sectionHeadingClass}>
        All players
      </h3>
      {totals.numbers ? (
        <Totals {...totals.numbers} />
      ) : (
        <div className="space-y-4 text-sm text-muted">
          {/* Not a FormError, which would scroll the page down to it as the page opens. */}
          <p role="alert">{totals.error}</p>
          {retryButton}
        </div>
      )}
    </section>
  );

  return (
    <>
      <BackToCollection />
      <p role="status" className="sr-only">
        {loading ? "Loading title…" : name}
      </p>

      {!isLoggedIn ? (
        <PageMessage title="Log in to see this title" hint="Its page opens as soon as you log in." />
      ) : loading ? (
        <div className={cn(columnsClass, "animate-pulse")} aria-hidden>
          <div>
            <div className={coverBoxClass} />
            <div className="mt-6 hidden h-48 rounded-lg bg-surface lg:block" />
          </div>
          <div className="space-y-6">
            <div className="h-9 w-56 max-w-full rounded-lg bg-surface" />
            <div className="h-16 max-w-lg rounded-lg bg-surface" />
            {/* The Add choices, which come before the Screenshots only when narrow. */}
            <div className="h-32 rounded-lg bg-surface lg:hidden" />
            <div className="hidden aspect-video rounded-lg bg-surface lg:block" />
          </div>
          <div className="hidden h-64 rounded-lg bg-surface lg:block" />
        </div>
      ) : !details ? (
        title?.unknown ? (
          <PageMessage role="alert" title="Title not found" hint="The Catalog has no title at this address." />
        ) : (
          <PageMessage role="alert" title="This title couldn't be loaded" hint={title?.error ?? ""}>
            <div className="mt-6">{retryButton}</div>
          </PageMessage>
        )
      ) : (
        <article className={cn(columnsClass, "pb-12")}>
          <div className="min-w-0 space-y-6">
            <div className={coverBoxClass}>
              <Cover coverUrl={details.coverUrl} width={240} height={320} large />
            </div>
            {isWide && factList}
          </div>

          <div className="min-w-0 space-y-6">
            <div>
              <h2 className="text-2xl font-semibold text-ink wrap-anywhere">{details.title}</h2>
              {released && <p className="mt-1 text-xs text-muted">{released}</p>}
              {details.summary && <Summary key={details.igdbId} text={details.summary} />}
            </div>

            {!isWide && addSection}
            {!isWide && factList}
            {details.screenshots.length > 0 && <Screenshots key={details.igdbId} urls={details.screenshots} />}
            {!isWide && totalsSection}

            {/* After the totals, which would push it down on a narrow screen. */}
            {totals && similar.length > 0 && <SimilarTitles titles={similar} />}

            {!title?.details && (
              <div role="alert" className="space-y-4 text-sm text-muted">
                <p>
                  {title?.unknown ? "The Catalog no longer has this title." : title?.error} This page shows what your
                  Collection keeps of it.
                </p>
                {!title?.unknown && retryButton}
              </div>
            )}
          </div>

          {isWide && (
            <div className="min-w-0 space-y-6">
              {addSection}
              {totalsSection}
            </div>
          )}
        </article>
      )}
    </>
  );
}
