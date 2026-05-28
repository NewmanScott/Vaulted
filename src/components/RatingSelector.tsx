import { cn } from "../lib/utils";
import { getRatingColor, UNRATED_COLOR } from "../lib/rating";

interface RatingSelectorProps {
  rating: number | null;
  onChange: (rating: number | null) => void;
}

const buttonClass =
  "h-7 min-w-0 rounded text-[9px] font-black transition-all border text-white/95 flex items-center justify-center";

export function RatingSelector({ rating, onChange }: RatingSelectorProps) {
  return (
    <div className="grid grid-cols-12 gap-1 w-full">
      <button
        type="button"
        onClick={() => onChange(null)}
        className={cn(
          buttonClass,
          rating === null
            ? "border-white shadow-[0_0_10px_rgba(255,255,255,0.25)]"
            : "border-transparent opacity-80 hover:opacity-100"
        )}
        style={{ backgroundColor: UNRATED_COLOR }}
      >
        NR
      </button>
      {Array.from({ length: 11 }, (_, r) => r).map((r) => (
        <button
          key={r}
          type="button"
          onClick={() => onChange(r)}
          className={cn(
            buttonClass,
            rating === r
              ? "border-white shadow-[0_0_10px_rgba(255,255,255,0.25)]"
              : "border-transparent opacity-80 hover:opacity-100"
          )}
          style={{ backgroundColor: getRatingColor(r) }}
        >
          {r}
        </button>
      ))}
    </div>
  );
}
