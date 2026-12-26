import { useId, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { usePopover } from "../lib/usePopover";
import { usePanelPlacement } from "../lib/usePanelPlacement";
import { isRated } from "../lib/rating";
import { cn } from "../lib/utils";
import { RatingSelector } from "./RatingSelector";
import { fieldLabelClass } from "./Modal";

/** Open state for a card's Rating popover. The card holds it, since choosing Complete can open it. */
export function useRatingPopover() {
  return usePopover<HTMLSpanElement>((root) => root.querySelector<HTMLElement>('[role="radio"][tabindex="0"]')?.focus());
}

interface RatingPickerProps {
  title: string;
  rating: number | null;
  onChange: (rating: number | null) => void;
  popover: ReturnType<typeof useRatingPopover>;
  /** What the trigger shows: the card's own Rating display. */
  children: ReactNode;
}

const ratingName = (rating: number | null) => (isRated(rating) ? `${rating} of 10` : "Not rated");

/** The Rating on a card, as a button that opens the twelve Rating cells. Picking one saves it. */
export function RatingPicker({ title, rating, onChange, popover, children }: RatingPickerProps) {
  const { open, setOpen, rootRef, triggerRef } = popover;
  const { anchorRef, panelRef, style } = usePanelPlacement(open);
  const labelId = useId();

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
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Rating: ${ratingName(rating)}. Change Rating of ${title}`}
        onClick={() => setOpen((isOpen) => !isOpen)}
        className={cn(
          "group/rating hit-44 -mx-1 inline-flex items-center gap-1 rounded px-1 text-subtle transition-colors hover:text-white",
          open && "text-white"
        )}
      >
        {children}
        <ChevronDown className={cn("size-3 transition-transform", open && "rotate-180")} strokeWidth={2.5} aria-hidden />
      </button>
      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-labelledby={labelId}
          onKeyDown={(e) => {
            if (e.key === "Tab") setOpen(false);
          }}
          style={style}
          className="absolute z-40 w-80 rounded-xl border border-white/10 bg-raised p-3 shadow-[0_8px_32px_rgba(0,0,0,0.6)]"
        >
          <p id={labelId} className={cn(fieldLabelClass, "mb-2.5")}>
            Rating<span className="sr-only"> for {title}</span>
          </p>
          <RatingSelector rating={rating} onChange={onChange} labelledBy={labelId} selectOnArrow={false} />
        </div>
      )}
    </span>
  );
}
