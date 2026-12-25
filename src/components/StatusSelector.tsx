import { GameStatus } from "../types";
import { cn } from "../lib/utils";
import { STATUS_OPTIONS } from "../lib/gameStatus";

interface StatusSelectorProps {
  value: GameStatus;
  onChange: (status: GameStatus) => void;
  size?: "sm" | "md";
  /** Accessible name for the group when no <legend> labels it. */
  label?: string;
}

export function StatusSelector({ value, onChange, size = "md", label }: StatusSelectorProps) {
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
            className={cn(
              "rounded-full border font-black uppercase tracking-widest transition-colors",
              size === "sm" ? "hit-44 px-3 py-1.5 text-[9px]" : "min-h-10 px-4 text-[10px]",
              selected
                ? "border-white bg-white text-black"
                : "border-white/10 bg-white/5 text-muted hover:border-white/25 hover:text-white"
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
