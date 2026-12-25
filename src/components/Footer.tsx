import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "../lib/utils";

interface FooterProps {
  page: number;
  total: number;
  totalPages: number;
  limit: number;
  setPage: (p: number | ((prev: number) => number)) => void;
}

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

export function Footer({ page, total, totalPages, limit, setPage }: FooterProps) {
  const visiblePages = getVisiblePages(page, totalPages);

  return (
    <footer className="shrink-0 border-t border-white/10 bg-canvas">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-2 px-4 py-3 sm:h-16 sm:grid-cols-3 sm:px-6 sm:py-0 lg:px-10">
      <p className="text-center text-[10px] uppercase tracking-widest tabular-nums text-subtle sm:text-left">
        {total === 0
          ? "No games"
          : `Showing ${Math.min((page - 1) * limit + 1, total)}–${Math.min(page * limit, total)} of ${total} ${total === 1 ? "game" : "games"}`}
      </p>

      <nav className="flex items-center justify-center gap-2" aria-label="Pagination">
        <button
          type="button"
          onClick={() => setPage((p) => Math.max(1, (p as number) - 1))}
          disabled={page <= 1}
          className="flex size-10 items-center justify-center rounded border border-white/10 text-ink transition-colors hover:bg-white/5 disabled:cursor-not-allowed disabled:border-white/5 disabled:text-white/25 disabled:hover:bg-transparent"
          aria-label="Previous page"
        >
          <ChevronLeft className="size-4" aria-hidden />
        </button>

        <div className="flex items-center gap-1">
          {visiblePages.map((pNum) => (
            <button
              key={pNum}
              type="button"
              onClick={() => setPage(pNum)}
              aria-current={page === pNum ? "page" : undefined}
              aria-label={`Page ${pNum}`}
              className={cn(
                "flex size-10 items-center justify-center rounded text-xs font-bold tabular-nums transition-colors",
                page === pNum ? "bg-white text-black" : "text-muted hover:bg-white/5 hover:text-white"
              )}
            >
              {pNum}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setPage((p) => Math.min(totalPages, (p as number) + 1))}
          disabled={page >= totalPages}
          className="flex size-10 items-center justify-center rounded border border-white/10 text-ink transition-colors hover:bg-white/5 disabled:cursor-not-allowed disabled:border-white/5 disabled:text-white/25 disabled:hover:bg-transparent"
          aria-label="Next page"
        >
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </nav>

      <div className="hidden sm:block" />
      </div>
    </footer>
  );
}
