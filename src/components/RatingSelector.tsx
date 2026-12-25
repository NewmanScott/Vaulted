import { cn } from "../lib/utils";
import { getRatingColor, UNRATED_COLOR } from "../lib/rating";

interface RatingSelectorProps {
  rating: number | null;
  onChange: (rating: number | null) => void;
}

const buttonClass =
  "flex h-10 min-w-0 items-center justify-center rounded border text-xs font-black tabular-nums text-white transition-[opacity,border-color] sm:h-8 sm:text-[10px]";

const RATING_CHOICES: (number | null)[] = [null, ...Array.from({ length: 11 }, (_, r) => r)];

export function RatingSelector({ rating, onChange }: RatingSelectorProps) {
  return (
    <div className="grid w-full grid-cols-6 gap-1.5 sm:grid-cols-12 sm:gap-1">
      {RATING_CHOICES.map((value) => {
        const selected = rating === value;
        return (
          <button
            key={value ?? "nr"}
            type="button"
            aria-pressed={selected}
            title={value === null ? "Not rated" : undefined}
            onClick={() => onChange(value)}
            className={cn(
              buttonClass,
              selected
                ? "border-white shadow-[0_0_0_1px_#fff]"
                : "border-transparent opacity-75 hover:opacity-100"
            )}
            style={{ backgroundColor: value === null ? UNRATED_COLOR : getRatingColor(value) }}
          >
            {value === null ? "NR" : value}
          </button>
        );
      })}
    </div>
  );
}
