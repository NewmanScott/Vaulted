import { useRef, type KeyboardEvent } from "react";
import { Check, ChevronDown } from "lucide-react";
import { GameStatus } from "../types";
import { STATUS_OPTIONS } from "../lib/gameStatus";
import { usePopover } from "../lib/usePopover";
import { usePanelPlacement } from "../lib/usePanelPlacement";
import { cn } from "../lib/utils";

interface StatusMenuProps {
  title: string;
  status: GameStatus;
  onChange: (status: GameStatus) => void;
}

const statusLabel = (status: GameStatus) => STATUS_OPTIONS.find((option) => option.value === status)?.label ?? status;

/** The Status on a card, as a button that opens the four Statuses. Picking one changes it. */
export function StatusMenu({ title, status, onChange }: StatusMenuProps) {
  const { open, setOpen, close, rootRef, triggerRef } = usePopover<HTMLSpanElement>((root) =>
    root.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
  );
  const { anchorRef, panelRef, style } = usePanelPlacement(open);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const label = statusLabel(status);

  const pick = (next: GameStatus) => {
    close(true);
    if (next !== status) onChange(next);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Tab") {
      setOpen(false);
      return;
    }
    const items = itemRefs.current.filter((item): item is HTMLButtonElement => item !== null);
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const last = items.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: index >= last ? 0 : index + 1,
      ArrowUp: index <= 0 ? last : index - 1,
      Home: 0,
      End: last,
    };
    if (!(e.key in moves)) return;
    e.preventDefault();
    items[moves[e.key]]?.focus();
  };

  return (
    <span
      ref={(el) => {
        rootRef.current = el;
        anchorRef.current = el;
      }}
      className="relative inline-flex"
    >
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Status: ${label}. Change Status of ${title}`}
        onClick={() => setOpen((isOpen) => !isOpen)}
        className={cn(
          "hit-44 -mx-1 inline-flex items-center gap-0.5 rounded px-1 transition-colors hover:text-white",
          open && "text-white"
        )}
      >
        {label}
        <ChevronDown className={cn("size-3 transition-transform", open && "rotate-180")} strokeWidth={2.5} aria-hidden />
      </button>
      {open && (
        <div
          ref={panelRef}
          role="menu"
          aria-label={`Status of ${title}`}
          onKeyDown={handleKeyDown}
          style={style}
          className="absolute z-40 w-44 rounded-xl border border-white/10 bg-raised p-1.5 shadow-[0_8px_32px_rgba(0,0,0,0.6)]"
        >
          {STATUS_OPTIONS.map((option, index) => {
            const checked = option.value === status;
            return (
              <button
                key={option.value}
                ref={(el) => {
                  itemRefs.current[index] = el;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                tabIndex={-1}
                onClick={() => pick(option.value)}
                className={cn(
                  "flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-xs font-bold uppercase tracking-widest transition-colors",
                  checked ? "text-white" : "text-muted hover:bg-white/5 hover:text-white focus-visible:bg-white/5"
                )}
              >
                {option.label}
                {checked && <Check className="size-3.5" strokeWidth={2.75} aria-hidden />}
              </button>
            );
          })}
        </div>
      )}
    </span>
  );
}
