import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Grid2X2, List, SlidersHorizontal } from "lucide-react";
import { cn } from "../lib/utils";
import { usePopover } from "../lib/usePopover";
import { ViewMode, SortOption, SortOrder, StatusFilter } from "../types";
import { STATUS_FILTERS } from "../lib/gameStatus";
import { NavSelect } from "./NavSelect";

interface SubNavigationProps {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  sort: SortOption;
  order: SortOrder;
  onSortBy: (sort: SortOption, order: SortOrder) => void;
  limit: number;
  onPageSizeChange: (limit: number) => void;
  statusFilter: StatusFilter;
  onFilterByStatus: (status: StatusFilter) => void;
}

const PAGE_SIZES = [10, 50, 100];

const LAYOUTS: { value: ViewMode; label: string; Icon: typeof Grid2X2 }[] = [
  { value: "grid", label: "Grid", Icon: Grid2X2 },
  { value: "list", label: "List", Icon: List },
];

const SORT_OPTIONS = [
  { value: "addedAt-desc", label: "Recent" },
  { value: "addedAt-asc", label: "Oldest" },
  { value: "rating-desc", label: "Rating" },
  { value: "title-asc", label: "A–Z" },
];

const SHORTCUTS = [
  { keys: ["/"], action: "Search" },
  { keys: ["A"], action: "Add Game" },
  { keys: ["1", "5"], action: "Status filter" },
];

/** Which edges of a horizontal scroller have more content past them. */
function useScrollEdges() {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setEdges({ start: el.scrollLeft > 1, end: el.scrollLeft < max - 1 });
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    el.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, [measure]);

  return { ref, edges };
}

const FADE = "2rem";

function StatusFilters({ statusFilter, onFilterByStatus }: Pick<SubNavigationProps, "statusFilter" | "onFilterByStatus">) {
  const { ref, edges } = useScrollEdges();
  const mask = `linear-gradient(to right, ${edges.start ? "transparent" : "#000"}, #000 ${FADE}, #000 calc(100% - ${FADE}), ${edges.end ? "transparent" : "#000"})`;

  // Keep the selected filter in view when it changes, e.g. from a shortcut.
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [statusFilter, ref]);

  return (
    <div className="min-w-0 rounded-lg border border-white/10 bg-white/5 p-0.5 md:shrink-0">
      <div
        ref={ref}
        className="no-scrollbar flex items-center gap-0.5 overflow-x-auto"
        style={{ maskImage: mask, WebkitMaskImage: mask }}
        role="group"
        aria-label="Filter by status"
      >
        {STATUS_FILTERS.map((tab, index) => (
          <button
            key={tab.value}
            type="button"
            aria-pressed={statusFilter === tab.value}
            aria-keyshortcuts={String(index + 1)}
            title={`${tab.label} (${index + 1})`}
            onClick={() => onFilterByStatus(tab.value)}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-md px-3 text-xs font-semibold transition-colors",
              statusFilter === tab.value ? "bg-white/10 text-white" : "text-muted hover:text-white"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const OPTION =
  "flex min-h-11 w-full items-center gap-2.5 rounded-md px-3 text-left text-xs font-semibold transition-colors";

type ViewMenuProps = Pick<SubNavigationProps, "viewMode" | "onViewModeChange" | "limit" | "onPageSizeChange"> & {
  sortValue: string;
  onSortChange: (value: string) => void;
};

function ViewMenu({ viewMode, onViewModeChange, limit, onPageSizeChange, sortValue, onSortChange }: ViewMenuProps) {
  const panelId = useId();
  const { open, setOpen, rootRef, triggerRef } = usePopover((root) =>
    root.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus()
  );

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((isOpen) => !isOpen)}
        aria-expanded={open}
        aria-controls={panelId}
        className={cn(
          "inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-lg border px-3 text-xs font-bold uppercase tracking-widest transition-colors",
          open
            ? "border-white/20 bg-white/10 text-white"
            : "border-white/10 bg-white/5 text-ink/85 hover:border-white/20 hover:bg-white/[0.07] hover:text-white"
        )}
      >
        <SlidersHorizontal className="size-3.5" aria-hidden />
        <span className="sr-only sm:not-sr-only">View</span>
      </button>

      {open && (
        <div
          id={panelId}
          className="absolute right-0 top-full z-50 mt-2 w-60 rounded-xl border border-white/10 bg-raised p-1.5 shadow-[0_8px_32px_rgba(0,0,0,0.6)]"
        >
          {/* Below md the Sort select is hidden, so Sort lives here. */}
          <div className="mb-2 md:hidden">
            <p className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.2em] text-subtle" id={`${panelId}-sort`}>
              Sort
            </p>
            <div role="group" aria-labelledby={`${panelId}-sort`} className="grid grid-cols-2 gap-1">
              {SORT_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={sortValue === option.value}
                  onClick={() => onSortChange(option.value)}
                  className={cn(
                    OPTION,
                    sortValue === option.value ? "bg-white/10 text-white" : "text-muted hover:bg-white/5 hover:text-white"
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <p className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.2em] text-subtle" id={`${panelId}-layout`}>
            Layout
          </p>
          <div role="group" aria-labelledby={`${panelId}-layout`} className="grid grid-cols-2 gap-1">
            {LAYOUTS.map(({ value, label, Icon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={viewMode === value}
                onClick={() => onViewModeChange(value)}
                className={cn(
                  OPTION,
                  viewMode === value ? "bg-white/10 text-white" : "text-muted hover:bg-white/5 hover:text-white"
                )}
              >
                <Icon className="size-4" aria-hidden />
                {label}
              </button>
            ))}
          </div>

          <p className="mt-2 px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.2em] text-subtle" id={`${panelId}-size`}>
            Games per page
          </p>
          <div role="group" aria-labelledby={`${panelId}-size`} className="grid grid-cols-3 gap-1">
            {PAGE_SIZES.map((size) => (
              <button
                key={size}
                type="button"
                aria-pressed={limit === size}
                onClick={() => onPageSizeChange(size)}
                className={cn(
                  OPTION,
                  "justify-center tabular-nums",
                  limit === size ? "bg-white/10 text-white" : "text-muted hover:bg-white/5 hover:text-white"
                )}
              >
                {size}
              </button>
            ))}
          </div>

          <div className="mt-2 hidden border-t border-white/5 px-3 pb-1.5 pt-3 [@media(hover:hover)]:block">
            <p className="pb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-subtle">Shortcuts</p>
            <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-xs text-muted">
              {SHORTCUTS.map(({ keys, action }) => (
                <div key={action} className="contents">
                  <dt className="flex items-center gap-1">
                    {keys.map((key, i) => (
                      <span key={key} className="flex items-center gap-1">
                        {i > 0 && <span className="text-subtle">–</span>}
                        <kbd className="min-w-5 rounded border border-white/15 px-1.5 text-center font-sans leading-5 text-ink">{key}</kbd>
                      </span>
                    ))}
                  </dt>
                  <dd>{action}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}

export function SubNavigation({
  viewMode,
  onViewModeChange,
  sort,
  order,
  onSortBy,
  limit,
  onPageSizeChange,
  statusFilter,
  onFilterByStatus,
}: SubNavigationProps) {
  const sortValue = `${sort}-${order}`;
  const changeSort = (value: string) => {
    const [newSort, newOrder] = value.split("-");
    onSortBy(newSort as SortOption, newOrder as SortOrder);
  };

  return (
    <div className="border-b border-white/5 bg-canvas">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        <div className="flex items-center justify-between gap-2 py-3 md:gap-4">
          <StatusFilters statusFilter={statusFilter} onFilterByStatus={onFilterByStatus} />

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden text-xs text-subtle lg:inline">Sort</span>
            <NavSelect
              ariaLabel="Sort collection"
              value={sortValue}
              options={SORT_OPTIONS}
              onChange={changeSort}
              className="hidden min-w-[6rem] md:block"
            />
            <ViewMenu
              viewMode={viewMode}
              onViewModeChange={onViewModeChange}
              limit={limit}
              onPageSizeChange={onPageSizeChange}
              sortValue={sortValue}
              onSortChange={changeSort}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
