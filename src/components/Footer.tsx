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
    <footer className="grid shrink-0 grid-cols-1 items-center border-t border-white/10 bg-[#0a0a0a] px-4 py-4 sm:grid-cols-3 sm:px-6 sm:py-0 sm:h-16 lg:px-10">
      <div className="text-[10px] uppercase tracking-widest text-gray-500 hidden sm:block">
        Showing {Math.min((page - 1) * limit + 1, total)}-{Math.min(page * limit, total)} of {total} games
      </div>

      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => setPage((p) => Math.max(1, (p as number) - 1))}
          disabled={page <= 1}
          className="w-8 h-8 flex items-center justify-center border border-white/10 rounded hover:bg-white/5 disabled:opacity-10 transition-colors"
          aria-label="Previous page"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1">
          {visiblePages.map((pNum) => (
            <button
              key={pNum}
              type="button"
              onClick={() => setPage(pNum)}
              className={cn(
                "w-8 h-8 flex items-center justify-center text-xs font-bold rounded transition-colors",
                page === pNum ? "bg-white text-black" : "hover:bg-white/5"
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
          className="w-8 h-8 flex items-center justify-center border border-white/10 rounded hover:bg-white/5 disabled:opacity-10 transition-colors"
          aria-label="Next page"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="hidden sm:block" />
    </footer>
  );
}
