import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "../lib/utils";
import { pageWidthClass } from "./controlStyles";

interface FooterProps {
  page: number;
  total: number;
  totalPages: number;
  limit: number;
  onGoToPage: (page: number) => void;
}

// The bar clips its corners, so the focus ring goes inside.
const pageButtonClass =
  "flex h-11 min-w-11 items-center justify-center px-2.5 text-sm font-medium text-control transition-colors hover:bg-line hover:text-ink focus-visible:-outline-offset-2 disabled:cursor-not-allowed disabled:text-control/30 disabled:hover:bg-transparent";

function getVisiblePages(current: number, total: number, max = 5): number[] {
  if (total <= max) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  let start = Math.max(1, current - Math.floor(max / 2));
  let end = start + max - 1;

  if (end > total) {
    end = total;
    start = end - max + 1;
  }

  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

export function Footer({ page, total, totalPages, limit, onGoToPage }: FooterProps) {
  const visiblePages = getVisiblePages(page, totalPages);
  const summary =
    total === 0
      ? "No games"
      : `Showing ${Math.min((page - 1) * limit + 1, total)}–${Math.min(page * limit, total)} of ${total} ${total === 1 ? "game" : "games"}`;

  return (
    <footer className="shrink-0 border-t border-line bg-canvas">
      <div className={cn(pageWidthClass, "grid grid-cols-1 items-center gap-2 py-3 sm:h-16 sm:grid-cols-3 sm:py-0")}>
        <p className="text-center text-xs text-muted sm:text-left">{summary}</p>

        <nav className="flex justify-center" aria-label="Pagination">
          <div className="flex items-center divide-x divide-line overflow-hidden rounded-lg bg-surface ring-1 ring-inset ring-line">
            <button
              type="button"
              onClick={() => onGoToPage(Math.max(1, page - 1))}
              disabled={page <= 1}
              aria-label="Previous page"
              className={pageButtonClass}
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            {visiblePages.map((pNum) => (
              <button
                key={pNum}
                type="button"
                onClick={() => onGoToPage(pNum)}
                aria-current={page === pNum ? "page" : undefined}
                aria-label={`Page ${pNum}`}
                className={cn(
                  pageButtonClass,
                  page === pNum && "bg-accent text-accent-ink hover:bg-accent hover:text-accent-ink focus-visible:outline-accent-ink"
                )}
              >
                {pNum}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onGoToPage(Math.min(totalPages, page + 1))}
              disabled={page >= totalPages}
              aria-label="Next page"
              className={pageButtonClass}
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
        </nav>

        <div className="hidden sm:block" />
      </div>
    </footer>
  );
}
