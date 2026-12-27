import { useEffect, useRef, type ReactNode } from "react";
import { Star, X } from "lucide-react";
import { NoCover } from "./NoCover";
import { Game, GameChanges, GameStatus, ViewMode } from "../types";
import { getRatingColor, getRatingTextColor, isRated, UNRATED_COLOR } from "../lib/rating";
import { formatRating, formatReleaseYear } from "../lib/format";
import { RatingBadge } from "./RatingBadge";
import { getHighResCoverUrl } from "../lib/coverUrl";
import { cn } from "../lib/utils";
import type { QuickChangeOptions } from "../lib/useQuickChanges";
import { StatusMenu } from "./StatusMenu";
import { RatingPicker, useRatingPopover } from "./RatingPicker";

interface GameCardProps {
  game: Game;
  mode: ViewMode;
  onEdit: () => void;
  onDelete: () => void | Promise<void>;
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

function GameNotes({
  notes,
  className,
  truncate = false,
}: {
  notes: string;
  className?: string;
  truncate?: boolean;
}) {
  if (!notes.trim()) return null;

  return (
    <p className={className} title={truncate ? notes : undefined}>
      {notes}
    </p>
  );
}

function Cover({ game, width, height, className }: { game: Game; width: number; height: number; className?: string }) {
  if (!game.coverUrl) {
    return <NoCover />;
  }
  return (
    <img
      src={getHighResCoverUrl(game.coverUrl)!}
      alt=""
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      className={cn("h-full w-full object-cover", className)}
      referrerPolicy="no-referrer"
    />
  );
}

export function GameCard({ game, mode, onEdit, onDelete, onQuickChange, onReleaseHold }: GameCardProps) {
  const isList = mode === "list";
  const quick = useQuickControls(game, onQuickChange, onReleaseHold);

  if (isList) {
    const rated = isRated(game.rating);
    return (
      <div data-game-id={game._id} className="reveal-scope flex items-center gap-4 rounded-lg border border-white/5 bg-white/[0.02] p-3 transition-colors hover:bg-white/[0.05] sm:gap-6 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-4 sm:flex-none sm:gap-6 md:w-80">
          <button
            type="button"
            onClick={onEdit}
            className="h-14 w-11 shrink-0 overflow-hidden rounded border border-white/5 bg-raised transition-colors hover:border-white/20"
            aria-label={`Edit ${game.title}`}
          >
            <Cover game={game} width={44} height={56} />
          </button>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold tracking-tight">{game.title}</h3>
            <div className="mt-0.5 flex items-center gap-x-1 text-[11px] text-subtle">
              <span className="tabular-nums">{formatReleaseYear(game.releaseYear)}</span>
              <span aria-hidden>·</span>
              {quick.status}
              <span className="ml-2 inline-flex shrink-0 whitespace-nowrap">
                {quick.rating(
                  <>
                    <Star
                      className="size-2.5"
                      aria-hidden
                      style={{
                        fill: rated ? getRatingColor(game.rating!) : UNRATED_COLOR,
                        color: getRatingTextColor(game.rating),
                      }}
                    />
                    <span
                      className="text-[10px] font-bold uppercase tracking-wide tabular-nums"
                      style={{ color: getRatingTextColor(game.rating) }}
                    >
                      {formatRating(game.rating)}
                    </span>
                  </>
                )}
              </span>
            </div>
          </div>
        </div>

        <GameNotes
          notes={game.notes}
          truncate
          className="hidden min-w-0 max-w-xl flex-1 overflow-hidden text-ellipsis whitespace-nowrap border-l border-white/5 pl-2 text-[11px] text-muted md:block"
        />

        <div className="reveal-on-hover ml-auto flex shrink-0 items-center gap-1 transition-opacity">
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex min-h-11 items-center rounded-md px-3 text-xs font-bold uppercase tracking-widest text-muted underline underline-offset-4 hover:text-white"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label={`Delete ${game.title}`}
            className="inline-flex min-h-11 items-center rounded-md px-3 text-xs font-bold uppercase tracking-widest text-danger/80 transition-colors hover:bg-danger/10 hover:text-danger"
          >
            Delete
          </button>
        </div>
      </div>
    );
  }

  return (
    <div data-game-id={game._id} className="reveal-scope group relative flex gap-4 rounded-xl border border-white/5 bg-surface p-3 transition-colors hover:border-white/15 hover:bg-raised">
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Edit ${game.title}`}
        className="relative aspect-[3/4] w-24 shrink-0 self-start overflow-hidden rounded-md border border-white/5 bg-raised transition-colors hover:border-white/25"
      >
        <Cover game={game} width={96} height={128} />
      </button>
      <div className="flex min-w-0 flex-1 flex-col py-0.5">
        <h3 className="line-clamp-2 pr-8 text-sm font-bold leading-snug tracking-tight">{game.title}</h3>
        <p className="mt-1 flex flex-wrap items-center gap-x-1 text-[11px] text-subtle">
          <span className="tabular-nums">{formatReleaseYear(game.releaseYear)}</span>
          <span aria-hidden>·</span>
          {quick.status}
        </p>
        <GameNotes notes={game.notes} className="mt-2 line-clamp-3 text-xs leading-relaxed text-muted" />
        <div className="mt-auto flex pt-3">{quick.rating(<RatingBadge rating={game.rating} />)}</div>
      </div>
      <button
        type="button"
        onClick={onDelete}
        aria-label={`Delete ${game.title}`}
        className="reveal-on-hover hit-44 absolute right-2 top-2 rounded-md p-1.5 text-subtle transition-[opacity,color,background-color] hover:bg-danger/10 hover:text-danger"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
