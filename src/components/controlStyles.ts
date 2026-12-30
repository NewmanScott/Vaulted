import { cn } from "../lib/utils";

/** The one look of every control. Colors, text sizes and corners come from the theme in index.css. */

const buttonShape =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50";

export const primaryButtonClass = cn(buttonShape, "bg-accent text-accent-ink hover:bg-accent/90");

export const secondaryButtonClass = cn(
  buttonShape,
  "border border-line bg-surface text-control hover:bg-line hover:text-ink"
);

export const destructiveButtonClass = cn(buttonShape, "bg-danger text-canvas hover:bg-danger/90");

/** For actions that sit in a bar, row or toast and would be too heavy with a fill. */
export const quietButtonClass = cn(buttonShape, "min-w-11 px-3 text-control hover:bg-line hover:text-ink");

/** One of a set of choices, such as a Status. */
export const choiceClass = (selected: boolean) =>
  cn(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors",
    selected
      ? "border-accent bg-accent text-accent-ink"
      : "border-line bg-surface text-control hover:bg-line hover:text-ink"
  );

/** One of a row of underlined tabs. */
export const tabClass = (selected: boolean) =>
  cn(
    // The top border balances the underline, so the label stays centered in the row.
    "min-h-11 min-w-11 shrink-0 whitespace-nowrap border-y-2 border-transparent px-1 text-sm font-medium transition-colors",
    selected ? "border-b-accent text-ink" : "text-control hover:text-ink"
  );

export const fieldLabelClass = "mb-1.5 block text-xs font-medium text-muted";

export const fieldInputClass =
  "min-h-11 w-full rounded-lg border border-edge bg-surface px-3 py-2.5 text-sm text-ink transition-colors hover:border-muted focus:border-accent disabled:cursor-not-allowed disabled:opacity-60";

export const menuPanelClass = "rounded-xl border border-line bg-surface p-1.5 shadow-float";

export const menuItemClass =
  "flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium text-control transition-colors hover:bg-line hover:text-ink focus-visible:bg-line focus-visible:text-ink";

/** The page's column: 1280px of content from 1360px up. */
export const pageWidthClass = "mx-auto w-full max-w-340 px-4 sm:px-6 lg:px-10";
