import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "../lib/utils";

interface FooterProps {
  page: number;
  total: number;
  totalPages: number;
  limit: number;
  onGoToPage: (page: number) => void;
}

const arrowClass =
  "flex h-11 min-w-11 items-center justify-center px-2.5 text-muted transition-colors hover:bg-white/5 hover:text-ink disabled:cursor-not-allowed disabled:text-white/20 disabled:hover:bg-transparent";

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
    <footer className="shrink-0 border-t border-white/5 bg-canvas">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-2 px-4 py-3 sm:h-16 sm:grid-cols-3 sm:px-6 sm:py-0 lg:px-10">
        <p className="text-center text-xs tabular-nums text-subtle sm:text-left">{summary}</p>

        <nav className="flex justify-center" aria-label="Pagination">
          <div className="flex items-center divide-x divide-white/5 overflow-hidden rounded-lg ring-1 ring-inset ring-white/10">
            <button
              type="button"
              onClick={() => onGoToPage(Math.max(1, page - 1))}
              disabled={page <= 1}
              aria-label="Previous page"
              className={arrowClass}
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
                  "flex h-11 min-w-11 items-center justify-center px-2.5 text-xs font-semibold tabular-nums transition-colors",
                  page === pNum ? "bg-white/10 text-ink" : "text-muted hover:bg-white/5 hover:text-ink"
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
              className={arrowClass}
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
