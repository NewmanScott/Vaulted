import { ChevronDown } from "lucide-react";
import { cn } from "../lib/utils";

interface NavSelectOption {
  value: string;
  label: string;
}

interface NavSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: NavSelectOption[];
  ariaLabel: string;
  className?: string;
}

export function NavSelect({ value, onChange, options, ariaLabel, className }: NavSelectProps) {
  return (
    <div className={cn("relative", className)}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel}
        className={cn(
          "w-full appearance-none cursor-pointer truncate",
          "bg-white/5 border border-white/10 rounded-lg",
          "min-h-12 pl-3 pr-8",
          "text-xs font-bold uppercase tracking-widest text-ink/85",
          "hover:text-white hover:border-white/20 hover:bg-white/[0.07]",
          "focus:border-white/30 focus:bg-white/[0.07]",
          "transition-colors",
          "[color-scheme:dark]"
        )}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-subtle"
        aria-hidden
      />
    </div>
  );
}
