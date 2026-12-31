import { useEffect, useRef, type ReactNode } from "react";
import { Pencil, Star, X } from "lucide-react";
import { NoCover } from "./NoCover";
import { Game, GameChanges, GameStatus, ViewMode } from "../types";
import { getRatingColor, isRated } from "../lib/rating";
import { formatReleaseYear, NOT_RATED_LABEL } from "../lib/format";
import { getHighResCoverUrl } from "../lib/coverUrl";
import { cn } from "../lib/utils";
import type { QuickChangeOptions } from "../lib/useQuickChanges";
import { quietButtonClass } from "./controlStyles";
import { StatusMenu } from "./StatusMenu";
import { TitleLink } from "./TitleLink";
import { RatingPicker, useRatingPopover } from "./RatingPicker";

interface GameCardProps {
  game: Game;
  mode: ViewMode;
  onEdit: () => void;
  onRemove: () => void;
  /** Saves a Status or Rating picked on the card itself. */
  onQuickChange: (changes: GameChanges, options?: QuickChangeOptions) => void;
  /** The Rating follow-up closed without a pick: the held Game may leave the view. */
  onReleaseHold: () => void;
}

/**
 * The card's Status and Rating controls. Marking an unrated Game Complete opens the Rating next,
 * holding the card in view until that closes, so finishing and rating a Game is one motion.
 */
function useQuickControls(game: Game, onQuickChange: GameCardProps["onQuickChange"], onReleaseHold: () => void) {
  const ratingPopover = useRatingPopover();
  const followingUp = useRef(false);

  const changeStatus = (status: GameStatus) => {
    if (status === "complete" && !isRated(game.rating)) {
      followingUp.current = true;
      onQuickChange({ status }, { hold: true });
      ratingPopover.setOpen(true);
    } else {
      onQuickChange({ status });
    }
  };

  const changeRating = (rating: number | null) => {
    const wasFollowingUp = followingUp.current;
    followingUp.current = false;
    ratingPopover.close(true);
    if (rating !== game.rating || wasFollowingUp) onQuickChange({ rating });
  };

  const releaseHold = useRef(onReleaseHold);
  releaseHold.current = onReleaseHold;
  useEffect(() => {
    if (ratingPopover.open || !followingUp.current) return;
    followingUp.current = false;
    releaseHold.current();
  }, [ratingPopover.open]);
  // A refresh can take the card out of a filtered view mid follow-up; the hold must not outlive it.
  useEffect(
    () => () => {
      if (followingUp.current) releaseHold.current();
    },
    []
  );

  const status = <StatusMenu title={game.title} status={game.status} onChange={changeStatus} />;
  const rating = (children: ReactNode) => (
    <RatingPicker title={game.title} rating={game.rating} onChange={changeRating} popover={ratingPopover}>
      {children}
    </RatingPicker>
  );
  return { status, rating };
}

export function Cover({ coverUrl, width, height, large = false }: { coverUrl: string | null; width: number; height: number; large?: boolean }) {
  if (!coverUrl) {
    return <NoCover iconClassName={large ? "size-8" : undefined} label={large ? "No cover" : undefined} />;
  }
  return (
    <img
      src={getHighResCoverUrl(coverUrl)!}
      alt=""
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      className="h-full w-full object-cover"
      referrerPolicy="no-referrer"
    />
  );
}

/** A Rating on its own color. */
export function RatingNumber({ rating, className }: { rating: number; className?: string }) {
  // No vertical padding, so a rated card's line is as tall as an unrated one's.
  return (
    <span
      className={cn("min-w-7 rounded-lg px-1.5 text-center font-semibold text-ink", className)}
      style={{ backgroundColor: getRatingColor(rating) }}
    >
      {rating}
    </span>
  );
}

const coverLinkClass = "block shrink-0 overflow-hidden rounded-lg bg-surface transition-[filter] hover:brightness-110";

/** A button in a corner of a grid card's cover. */
const coverButtonClass =
  "reveal-on-hover hit-44 absolute top-2 rounded-lg bg-canvas/90 p-2 text-ink transition-[opacity,color] focus-visible:-outline-offset-2";

export function GameCard({ game, mode, onEdit, onRemove, onQuickChange, onReleaseHold }: GameCardProps) {
  const quick = useQuickControls(game, onQuickChange, onReleaseHold);
  const rating = isRated(game.rating) ? (
    <RatingNumber rating={game.rating} className="transition-[filter] hover:brightness-125" />
  ) : (
    NOT_RATED_LABEL
  );

  if (mode === "list") {
    return (
      <div data-game-id={game._id} className="reveal-scope flex flex-wrap items-center gap-x-4 gap-y-3 py-3 sm:gap-x-6 md:flex-nowrap">
        <div className="flex min-w-0 basis-full items-center gap-4 sm:flex-1 sm:basis-0 md:w-80 md:flex-none">
          <TitleLink igdbId={game.igdbId} className={cn(coverLinkClass, "h-16 w-12")} aria-label={game.title}>
            <Cover coverUrl={game.coverUrl} width={48} height={64} />
          </TitleLink>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold">{game.title}</h3>
            <div className="mt-0.5 flex items-center gap-x-1 text-xs text-muted">
              <span>{formatReleaseYear(game.releaseYear)}</span>
              <span className="mr-1" aria-hidden>·</span>
              {quick.status}
              <span className="ml-2 inline-flex shrink-0 whitespace-nowrap">
                {quick.rating(
                  <>
                    <Star className="size-2.5 fill-current" aria-hidden />
                    {rating}
                  </>
                )}
              </span>
            </div>
          </div>
        </div>

        {game.notes.trim() && (
          <p
            title={game.notes}
            className="min-w-0 basis-full truncate text-xs text-muted sm:order-last md:order-none md:max-w-xl md:flex-1 md:basis-0 md:border-l md:border-line md:pl-2"
          >
            {game.notes}
          </p>
        )}

        <div className="reveal-on-hover ml-auto flex shrink-0 items-center justify-end gap-1 transition-opacity">
          <button type="button" onClick={onEdit} aria-label={`Edit ${game.title}`} className={quietButtonClass}>
            Edit
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${game.title}`}
            className={cn(quietButtonClass, "text-danger hover:bg-danger/10 hover:text-danger")}
          >
            Remove
          </button>
        </div>
      </div>
    );
  }

  return (
    <div data-game-id={game._id} className="reveal-scope relative flex min-w-0 flex-col">
      <TitleLink igdbId={game.igdbId} aria-label={game.title} className={cn(coverLinkClass, "aspect-[3/4] w-full")}>
        <Cover coverUrl={game.coverUrl} width={240} height={320} large />
      </TitleLink>
      <h3 title={game.title} className="mt-2.5 line-clamp-2 text-sm font-semibold wrap-anywhere">
        {game.title}
      </h3>
      {/* At the bottom of the card, so it lines up along a row whether titles take one line or two. */}
      <div className="mt-auto flex items-center justify-between gap-2 whitespace-nowrap pt-1 text-xs text-muted">
        {quick.status}
        {quick.rating(rating)}
      </div>
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Edit ${game.title}`}
        className={cn(coverButtonClass, "left-2 hover:text-accent")}
      >
        <Pencil className="size-4" aria-hidden />
      </button>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${game.title}`}
        className={cn(coverButtonClass, "right-2 hover:text-danger")}
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
