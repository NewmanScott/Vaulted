import { GameStatus } from "../types";
import { cn } from "../lib/utils";
import { STATUS_OPTIONS } from "../lib/gameStatus";
import { choiceClass } from "./controlStyles";

interface StatusSelectorProps {
  value: GameStatus;
  onChange: (status: GameStatus) => void;
  size?: "sm" | "md";
  /** Accessible name for the group when no <legend> labels it. */
  label?: string;
}

export function StatusSelector({ value, onChange, size = "md", label }: StatusSelectorProps) {
  return (
    <div role={label ? "group" : undefined} aria-label={label} className={cn("flex flex-wrap", size === "sm" ? "gap-x-1.5 gap-y-3" : "gap-1.5")}>
      {STATUS_OPTIONS.map((option) => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(choiceClass(selected), size === "sm" && "hit-44 min-h-8")}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
