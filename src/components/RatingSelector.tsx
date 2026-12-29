import { useRef, useState, type KeyboardEvent } from "react";
import { cn } from "../lib/utils";
import { getRatingColor, UNRATED_COLOR } from "../lib/rating";

interface RatingSelectorProps {
  rating: number | null;
  onChange: (rating: number | null) => void;
  /** Id of the visible label that names the group. */
  labelledBy: string;
  /**
   * Arrow keys check the cell they reach, as native radios do. Off where each pick saves at once
   * (the card's Rating popover): there arrows only move, and Enter, Space or a tap picks.
   */
  selectOnArrow?: boolean;
}

// Two rows of six at every width: twelve cells in one row would drop under 44px wide in the Edit dialog.
const cellClass =
  "flex h-11 min-w-0 items-center justify-center rounded-lg border-2 text-xs font-semibold text-ink transition-[opacity,border-color]";

const RATING_CHOICES: (number | null)[] = [null, ...Array.from({ length: 11 }, (_, r) => r)];

const ratingName = (value: number | null) => (value === null ? "Not rated" : `Rating ${value} of 10`);

/** A radio group: Tab reaches the checked cell, arrow keys move and select, as native radios do. */
export function RatingSelector({ rating, onChange, labelledBy, selectOnArrow = true }: RatingSelectorProps) {
  const cellRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const checkedIndex = Math.max(0, RATING_CHOICES.indexOf(rating));
  const [focusedIndex, setFocusedIndex] = useState(checkedIndex);
  const tabStop = selectOnArrow ? checkedIndex : focusedIndex;

  const moveTo = (index: number) => {
    const last = RATING_CHOICES.length - 1;
    const next = index < 0 ? last : index > last ? 0 : index;
    if (selectOnArrow) onChange(RATING_CHOICES[next]);
    else setFocusedIndex(next);
    cellRefs.current[next]?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const moves: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      Home: 0,
      End: RATING_CHOICES.length - 1,
    };
    if (!(e.key in moves)) return;
    e.preventDefault();
    moveTo(moves[e.key]);
  };

  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="grid w-full grid-cols-6 gap-1.5">
      {RATING_CHOICES.map((value, index) => {
        const checked = rating === value;
        return (
          <button
            key={value ?? "nr"}
            ref={(el) => {
              cellRefs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={ratingName(value)}
            tabIndex={index === tabStop ? 0 : -1}
            onClick={() => onChange(value)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={cn(
              cellClass,
              checked
                ? "border-canvas ring-2 ring-accent focus-visible:outline-offset-4"
                : "border-transparent opacity-75 hover:opacity-100"
            )}
            style={{ backgroundColor: value === null ? UNRATED_COLOR : getRatingColor(value) }}
          >
            <span aria-hidden>{value === null ? "NR" : value}</span>
          </button>
        );
      })}
    </div>
  );
}
