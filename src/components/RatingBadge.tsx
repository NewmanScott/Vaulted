import { getRatingColor, isRated, UNRATED_COLOR } from "../lib/rating";

interface RatingBadgeProps {
  rating: number | null;
  className?: string;
}

export function RatingBadge({ rating, className = "" }: RatingBadgeProps) {
  if (!isRated(rating)) {
    return (
      <span
        className={`text-[10px] font-black px-2 py-0.5 rounded shadow-lg text-white/80 uppercase tracking-wide ${className}`}
        style={{ backgroundColor: UNRATED_COLOR }}
      >
        Not Rated
      </span>
    );
  }

  return (
    <span
      className={`text-[10px] font-black px-2 py-0.5 rounded shadow-lg text-white/95 ${className}`}
      style={{ backgroundColor: getRatingColor(rating) }}
    >
      {rating} / 10
    </span>
  );
}
