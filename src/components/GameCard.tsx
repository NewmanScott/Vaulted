import { motion } from "motion/react";
import { Star, X } from "lucide-react";
import { Game, ViewMode } from "../types";
import { getRatingColor, getRatingTextColor, isRated, UNRATED_COLOR } from "../lib/rating";
import { formatRating, formatReleaseYear } from "../lib/format";
import { RatingBadge } from "./RatingBadge";
import { getHighResCoverUrl } from "../lib/coverUrl";
import { cn } from "../lib/utils";

interface GameCardProps {
  game: Game;
  mode: ViewMode;
  onEdit: () => void;
  onDelete: () => void | Promise<void>;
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
    return (
      <div className="flex h-full w-full items-center justify-center p-1 text-center text-[8px] font-bold uppercase tracking-widest text-subtle">
        No cover
      </div>
    );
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

export function GameCard({ game, mode, onEdit, onDelete }: GameCardProps) {
  const isList = mode === "list";

  if (isList) {
    const rated = isRated(game.rating);
    return (
      <div className="reveal-scope flex items-center gap-4 rounded-lg border border-white/5 bg-white/[0.02] p-3 transition-colors hover:bg-white/[0.05] sm:gap-6 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-4 sm:flex-none sm:gap-6 md:w-80">
          <button
            type="button"
            onClick={onEdit}
            className="h-12 w-10 shrink-0 overflow-hidden rounded border border-white/5 bg-raised transition-colors hover:border-white/20"
            aria-label={`Edit ${game.title}`}
          >
            <Cover game={game} width={40} height={48} />
          </button>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold tracking-tight">{game.title}</h3>
            <div className="mt-0.5 flex items-center gap-3">
              <span className="text-[10px] font-medium uppercase tracking-tight tabular-nums text-subtle">
                {formatReleaseYear(game.releaseYear)}
              </span>
              <span className="flex items-center gap-1">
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
            className="inline-flex min-h-10 items-center rounded-md px-3 text-[10px] font-bold uppercase tracking-widest text-muted underline underline-offset-4 hover:text-white"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label={`Delete ${game.title}`}
            className="inline-flex min-h-10 items-center rounded-md px-3 text-[10px] font-bold uppercase tracking-widest text-danger/80 transition-colors hover:bg-danger/10 hover:text-danger"
          >
            Delete
          </button>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2 }}
      className="reveal-scope group"
    >
      <div className="group/cover relative mb-4">
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit ${game.title}`}
          className="relative block aspect-[3/4] w-full overflow-hidden rounded-xl border border-white/5 bg-raised text-left shadow-2xl hover:border-white/20"
        >
          <Cover
            game={game}
            width={264}
            height={352}
            className="transition-transform duration-700 group-hover/cover:scale-105"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

          <div className="pointer-events-none absolute left-3 top-3">
            <RatingBadge rating={game.rating} />
          </div>

          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity group-hover/cover:opacity-100">
            <span className="text-[10px] font-bold uppercase tracking-widest text-white">Edit</span>
          </div>
        </button>

        <button
          type="button"
          onClick={onDelete}
          aria-label={`Delete ${game.title}`}
          className="reveal-on-hover hit-44 absolute right-3 top-3 z-10 rounded-full bg-black/60 p-1.5 text-white/80 transition-[opacity,color,background-color] hover:bg-black/80 hover:text-danger"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <h3 className="text-sm font-bold tracking-tight">{game.title}</h3>
      <p className="mt-1 text-[10px] uppercase tracking-tight tabular-nums text-subtle">
        {formatReleaseYear(game.releaseYear)}
      </p>
      <GameNotes
        notes={game.notes}
        className="mt-3 whitespace-pre-wrap break-words text-[11px] leading-relaxed text-muted"
      />
    </motion.div>
  );
}
