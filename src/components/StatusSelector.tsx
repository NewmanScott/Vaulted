import { GameStatus } from "../types";
import { STATUS_OPTIONS } from "../lib/gameStatus";
import { choiceClass } from "./controlStyles";

interface StatusSelectorProps {
  value: GameStatus;
  onChange: (status: GameStatus) => void;
  /** Accessible name for the group when no <legend> labels it. */
  label?: string;
}

export function StatusSelector({ value, onChange, label }: StatusSelectorProps) {
  return (
    <div role={label ? "group" : undefined} aria-label={label} className="flex flex-wrap gap-1.5">
      {STATUS_OPTIONS.map((option) => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={choiceClass(selected)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
