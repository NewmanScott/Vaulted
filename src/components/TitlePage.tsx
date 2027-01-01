import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
import { formatAverage, StatTile, StatusBars } from "./StatsPage";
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

function AddTitle({ details, onAdd }: { details: TitleDetails; onAdd: TitlePageProps["onAdd"] }) {
  const [status, setStatus] = useState<GameStatus>("playing");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const add = async () => {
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

  return (
    <div className="space-y-4">
      <div>
        <p className={fieldLabelClass}>Status</p>
        <StatusSelector label={`Status for ${details.title}`} value={status} onChange={setStatus} />
      </div>
      <button type="button" aria-disabled={adding} onClick={() => void add()} className={primaryButtonClass}>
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
      <StatusBars byStatus={byStatus} total={playerCount} />
      <dl className="grid grid-cols-2 gap-3">
        <StatTile label="Average Rating">
          {averageRating === null ? (
            <span className="text-sm font-normal text-muted">Not enough Ratings yet</span>
          ) : (
            formatAverage(averageRating)
          )}
        </StatTile>
        <StatTile label="Ratings">{ratedCount}</StatTile>
      </dl>
    </div>
  );
}

function SimilarTitles({ titles }: { titles: TitlePreview[] }) {
  return (
    <section aria-labelledby="similar-titles" className="border-t border-line pt-4">
      <h3 id="similar-titles" className="mb-3 text-xs font-medium text-muted">
        Similar titles
      </h3>
      <ul className="grid grid-cols-3 gap-3 lg:grid-cols-6">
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
        { label: "Available platforms", names: details.platforms.map(({ name }) => name) },
        { label: "Genres", names: details.genres.map(({ name }) => name) },
      ].filter(({ names }) => names.length > 0)
    : [];

  const retryButton = (
    <button type="button" onClick={onRetry} className={secondaryButtonClass}>
      Try again
    </button>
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
        <div className="flex animate-pulse flex-col gap-6 sm:flex-row sm:gap-8 lg:gap-10" aria-hidden>
          <div className="aspect-[3/4] w-44 shrink-0 rounded-lg bg-surface sm:w-60 lg:w-72" />
          <div className="flex-1">
            <div className="h-7 w-56 rounded-lg bg-surface" />
            <div className="mt-6 h-20 rounded-lg bg-surface" />
          </div>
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
        <article className="flex flex-col gap-6 pb-12 sm:flex-row sm:gap-8 lg:gap-10">
          <div className="aspect-[3/4] w-44 shrink-0 self-start overflow-hidden rounded-lg bg-surface sm:w-60 lg:w-72">
            <Cover coverUrl={details.coverUrl} width={288} height={384} large />
          </div>

          <div className="min-w-0 flex-1 space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-ink wrap-anywhere">{details.title}</h2>
              {released && <p className="mt-1 text-xs text-muted">{released}</p>}
              {details.summary && <Summary key={details.igdbId} text={details.summary} />}
            </div>

            {!inCollection && (
              <section aria-label="Your Collection" className="border-y border-line py-4">
                {owned?.error ? (
                  <div className="space-y-4">
                    <FormError>{owned.error}</FormError>
                    {retryButton}
                  </div>
                ) : game ? (
                  <p className="text-sm text-muted">Removed from your Collection.</p>
                ) : (
                  <AddTitle details={details} onAdd={addAndFocus} />
                )}
              </section>
            )}

            {facts.length > 0 && (
              <dl className="space-y-4">
                {facts.map(({ label, names }) => (
                  <div key={label}>
                    <dt className={fieldLabelClass}>{label}</dt>
                    <dd className="text-sm text-ink wrap-anywhere">{names.join(", ")}</dd>
                  </div>
                ))}
              </dl>
            )}

            {details.screenshots.length > 0 && <Screenshots key={details.igdbId} urls={details.screenshots} />}

            {totals && (
              <section aria-labelledby="all-players" className="border-t border-line pt-4">
                <h3 id="all-players" className="mb-3 text-xs font-medium text-muted">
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
            )}

            {/* After the totals, which would push it down. */}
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
        </article>
      )}
    </>
  );
}
