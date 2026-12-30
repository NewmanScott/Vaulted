import { useRef, type KeyboardEvent } from "react";
import { Check } from "lucide-react";
import { GameStatus } from "../types";
import { STATUS_OPTIONS } from "../lib/gameStatus";
import { usePopover } from "../lib/usePopover";
import { usePanelPlacement } from "../lib/usePanelPlacement";
import { cn } from "../lib/utils";
import { menuItemClass, menuPanelClass } from "./controlStyles";

interface StatusMenuProps {
  title: string;
  status: GameStatus;
  onChange: (status: GameStatus) => void;
}

const DOT_COLORS: Record<GameStatus, string> = {
  playing: "bg-playing",
  complete: "bg-complete",
  backlog: "bg-backlog",
  dropped: "bg-dropped",
};

const StatusDot = ({ status }: { status: GameStatus }) => (
  <span className={cn("size-2 shrink-0 rounded-full", DOT_COLORS[status])} aria-hidden />
);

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
          "hit-44 -mx-1 inline-flex items-center gap-1.5 rounded-lg px-1 transition-colors hover:text-ink",
          open && "text-ink"
        )}
      >
        <StatusDot status={status} />
        {label}
      </button>
      {open && (
        <div
          ref={panelRef}
          role="menu"
          aria-label={`Status of ${title}`}
          onKeyDown={handleKeyDown}
          style={style}
          className={cn(menuPanelClass, "absolute z-40 w-44")}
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
                className={cn(menuItemClass, checked && "text-ink")}
              >
                <StatusDot status={option.value} />
                {option.label}
                {checked && <Check className="ml-auto size-4 text-accent" strokeWidth={2.75} aria-hidden />}
              </button>
            );
          })}
        </div>
      )}
    </span>
  );
}
