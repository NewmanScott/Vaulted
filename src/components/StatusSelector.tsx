import { GameStatus } from "../types";
import { cn } from "../lib/utils";
import { STATUS_OPTIONS } from "../lib/gameStatus";

interface StatusSelectorProps {
  value: GameStatus;
  onChange: (status: GameStatus) => void;
  size?: "sm" | "md";
}

export function StatusSelector({ value, onChange, size = "md" }: StatusSelectorProps) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {STATUS_OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          onMouseDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            onChange(option.value);
          }}
          onClick={(e) => {
            e.stopPropagation();
            onChange(option.value);
          }}
          className={cn(
            "rounded-full font-black uppercase tracking-widest transition-all border",
            size === "sm"
              ? "px-2.5 py-1 text-[9px]"
              : "px-4 py-2 text-[10px]",
            value === option.value
              ? "bg-white text-black border-white"
              : "bg-white/5 text-gray-400 border-white/5 hover:border-white/20"
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
