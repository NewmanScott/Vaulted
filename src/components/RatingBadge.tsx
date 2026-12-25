import { getRatingColor, isRated, UNRATED_COLOR } from "../lib/rating";
import { formatRating } from "../lib/format";
import { cn } from "../lib/utils";

interface RatingBadgeProps {
  rating: number | null;
  className?: string;
}

export function RatingBadge({ rating, className }: RatingBadgeProps) {
  return (
    <span
      className={cn(
        "rounded px-2 py-0.5 text-[10px] font-black tabular-nums text-white shadow-lg",
        !isRated(rating) && "uppercase tracking-wide",
        className,
      )}
      style={{ backgroundColor: isRated(rating) ? getRatingColor(rating) : UNRATED_COLOR }}
    >
      {formatRating(rating)}
    </span>
  );
}
