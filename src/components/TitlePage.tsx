import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { NOT_RATED_LABEL } from "../lib/format";
import { STATUS_COLORS, STATUS_OPTIONS, statusLabel } from "../lib/gameStatus";
import { isRated } from "../lib/rating";
import { followInApp, leftCollectionUrl, returnToCollection } from "../lib/titleUrl";
import type { useTitlePage } from "../lib/useTitlePage";
import { cn } from "../lib/utils";
import { VaultedClientError } from "../lib/vaultedClient";
import type { Game, GameStatus, TitleDetails, TitleTotals } from "../types";
import { fieldLabelClass, primaryButtonClass, quietButtonClass, secondaryButtonClass } from "./controlStyles";
import { Cover, RatingNumber } from "./GameCard";
import { FormError } from "./Modal";
import { CountRow, formatAverage, StatTile } from "./StatsModal";
import { StatusDot } from "./StatusMenu";
import { StatusSelector } from "./StatusSelector";

interface TitlePageProps {
  page: ReturnType<typeof useTitlePage>;
  isLoggedIn: boolean;
  /** Whether the player's Game was removed and is in its Undo window. */
  isRemoved: boolean;
  onRetry: () => void;
  onEdit: (game: Game) => void;
  /** Rejects with a user-facing message when the title can't be added. */
  onAdd: (title: TitleDetails, status: GameStatus) => Promise<void>;
}

/** What a Game keeps of its title, for when the Catalog can't say. */
function detailsFrom({ igdbId, title, coverUrl, releaseYear, genres, availablePlatforms }: Game): TitleDetails {
  return { igdbId, title, coverUrl, releaseYear, genres, platforms: availablePlatforms, publishers: [] };
}

function Message({ title, hint, role, children }: { title: string; hint: string; role?: "alert"; children?: ReactNode }) {
  return (
    <div role={role} className="flex flex-col items-center px-6 py-20 text-center sm:py-28">
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      <p className="mt-1.5 max-w-xs text-balance text-sm text-muted">{hint}</p>
      {children}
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
      <dl className="space-y-3">
        {STATUS_OPTIONS.map(({ value, label }) => (
          <CountRow key={value} label={label} count={byStatus[value]} max={playerCount} barClassName={STATUS_COLORS[value]} />
        ))}
      </dl>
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

/** The page of one Catalog title, with the player's own Status and Rating when it is in their Collection, and every player's totals. */
export function TitlePage({ page, isLoggedIn, isRemoved, onRetry, onEdit, onAdd }: TitlePageProps) {
  const { title, owned, totals } = page;
  const game = owned?.game ?? null;
  const loading = isLoggedIn && (!title || !owned);
  const details = loading ? null : (title?.details ?? (game && detailsFrom(game)));
  const name = details?.title;

  useEffect(() => {
    document.title = name ? `${name} · Vaulted` : "Vaulted";
    return () => {
      document.title = "Vaulted";
    };
  }, [name]);

  const editRef = useRef<HTMLButtonElement>(null);
  /** Adding the title takes the Add button away, so focus moves to the Edit button that replaces it. */
  const adding = useRef(false);
  const addAndFocus: TitlePageProps["onAdd"] = async (added, status) => {
    adding.current = true;
    await onAdd(added, status);
  };
  useEffect(() => {
    if (!adding.current || !editRef.current) return;
    adding.current = false;
    if (document.activeElement === document.body) editRef.current.focus();
  }, [game]);

  const facts = details
    ? [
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
      <a
        href={leftCollectionUrl()}
        onClick={(e) => followInApp(e, returnToCollection)}
        className={cn(quietButtonClass, "-ml-3 mb-4")}
      >
        <ChevronLeft className="size-4" aria-hidden />
        Back to Collection
      </a>
      <p role="status" className="sr-only">
        {loading ? "Loading title…" : name}
      </p>

      {!isLoggedIn ? (
        <Message title="Log in to see this title" hint="Its page opens as soon as you log in." />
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
          <Message role="alert" title="Title not found" hint="The Catalog has no title at this address." />
        ) : (
          <Message role="alert" title="This title couldn't be loaded" hint={title?.error ?? ""}>
            <div className="mt-6">{retryButton}</div>
          </Message>
        )
      ) : (
        <article className="flex flex-col gap-6 pb-12 sm:flex-row sm:gap-8 lg:gap-10">
          <div className="aspect-[3/4] w-44 shrink-0 self-start overflow-hidden rounded-lg bg-surface sm:w-60 lg:w-72">
            <Cover coverUrl={details.coverUrl} width={288} height={384} large />
          </div>

          <div className="min-w-0 flex-1 space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-ink wrap-anywhere">{details.title}</h2>
              {details.releaseYear && <p className="mt-1 text-xs text-muted">{details.releaseYear}</p>}
            </div>

            <section aria-label="Your Collection" className="border-y border-line py-4">
              {owned?.error ? (
                <div className="space-y-4">
                  <FormError>{owned.error}</FormError>
                  {retryButton}
                </div>
              ) : game && isRemoved ? (
                <p className="text-sm text-muted">Removed from your Collection.</p>
              ) : game ? (
                <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
                  <dl className="flex gap-8 text-xs text-ink">
                    <div>
                      <dt className={fieldLabelClass}>Status</dt>
                      <dd className="flex items-center gap-1.5">
                        <StatusDot status={game.status} />
                        {statusLabel(game.status)}
                      </dd>
                    </div>
                    <div>
                      <dt className={fieldLabelClass}>Rating</dt>
                      <dd className="flex">
                        {isRated(game.rating) ? (
                          <RatingNumber rating={game.rating} />
                        ) : (
                          <span className="text-muted">{NOT_RATED_LABEL}</span>
                        )}
                      </dd>
                    </div>
                  </dl>
                  <button ref={editRef} type="button" onClick={() => onEdit(game)} className={secondaryButtonClass}>
                    Edit
                  </button>
                </div>
              ) : (
                <AddTitle details={details} onAdd={addAndFocus} />
              )}
            </section>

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

            {totals && (
              <section aria-labelledby="all-players" className="border-t border-line pt-4">
                <h3 id="all-players" className={fieldLabelClass}>
                  All players
                </h3>
                {totals.counts ? (
                  <Totals {...totals.counts} />
                ) : (
                  <div className="space-y-4">
                    <FormError>{totals.error}</FormError>
                    {retryButton}
                  </div>
                )}
              </section>
            )}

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
