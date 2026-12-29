import { ChevronDown } from "lucide-react";
import { cn } from "../lib/utils";
import { fieldInputClass } from "./controlStyles";

interface NavSelectOption {
  value: string;
  label: string;
}

interface NavSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: NavSelectOption[];
  /** For a select with a visible <label>. Without one, give an ariaLabel. */
  id?: string;
  ariaLabel?: string;
  className?: string;
}

/** The one dropdown, in the page and in dialogs. */
export function NavSelect({ value, onChange, options, id, ariaLabel, className }: NavSelectProps) {
  return (
    <div className={cn("relative", className)}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        id={id}
        aria-label={ariaLabel}
        className={cn(fieldInputClass, "cursor-pointer appearance-none truncate pr-9")}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted"
        aria-hidden
      />
    </div>
  );
}
