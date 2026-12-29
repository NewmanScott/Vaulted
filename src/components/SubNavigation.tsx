import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Grid2X2, List, SlidersHorizontal } from "lucide-react";
import { cn } from "../lib/utils";
import { usePopover } from "../lib/usePopover";
import { PAGE_SIZES, ViewMode, SortOption, SortOrder, StatusFilter } from "../types";
import { SORT_CHOICES } from "../lib/collectionUrl";
import { STATUS_FILTERS } from "../lib/gameStatus";
import { choiceClass, fieldLabelClass, menuPanelClass, pageWidthClass, secondaryButtonClass } from "./controlStyles";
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
  /** The Platform and Genre filters: in the row from xl, in the View menu below that. */
  filters: ReactNode;
  /** Whether one of them is on. */
  isFiltered: boolean;
}

const LAYOUTS: { value: ViewMode; label: string; Icon: typeof Grid2X2 }[] = [
  { value: "grid", label: "Grid", Icon: Grid2X2 },
  { value: "list", label: "List", Icon: List },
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
    <div
      ref={ref}
      className="no-scrollbar -ml-1 flex min-w-0 gap-4 self-stretch overflow-x-auto"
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
            // The row clips its overflow, so the focus ring goes inside.
            // The top border balances the underline, so the label stays centered in the row.
            "min-w-11 shrink-0 scroll-mx-8 whitespace-nowrap border-y-2 px-1 border-transparent text-sm font-medium transition-colors focus-visible:-outline-offset-2",
            statusFilter === tab.value ? "border-b-accent text-ink" : "text-control hover:text-ink"
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

function LayoutChoices({ viewMode, onViewModeChange, iconOnly }: Pick<SubNavigationProps, "viewMode" | "onViewModeChange"> & { iconOnly?: boolean }) {
  return LAYOUTS.map(({ value, label, Icon }) => (
    <button
      key={value}
      type="button"
      aria-pressed={viewMode === value}
      title={iconOnly ? label : undefined}
      onClick={() => onViewModeChange(value)}
      className={cn(choiceClass(viewMode === value), iconOnly ? "min-w-11 px-0" : "justify-start")}
    >
      <Icon className="size-4" aria-hidden />
      <span className={cn(iconOnly && "sr-only")}>{label}</span>
    </button>
  ));
}

type ViewMenuProps = Pick<SubNavigationProps, "viewMode" | "onViewModeChange" | "limit" | "onPageSizeChange" | "filters" | "isFiltered"> & {
  sortSelect: ReactNode;
};

function ViewMenu({ viewMode, onViewModeChange, limit, onPageSizeChange, filters, isFiltered, sortSelect }: ViewMenuProps) {
  const panelId = useId();
  const { open, setOpen, rootRef, triggerRef } = usePopover((root) =>
    // The first one showing: what the row has room for is hidden here.
    Array.from(root.querySelectorAll<HTMLElement>('select, [aria-pressed="true"]')).find((el) => el.offsetParent !== null)?.focus()
  );

  return (
    <div
      ref={rootRef}
      className="relative"
      // Tabbing out closes it, and so does clearing the filters, which moves focus to the collection.
      onBlur={(e) => {
        // A dialog opened by a shortcut doesn't: it gives focus back here when it closes.
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget) && !e.relatedTarget.closest('[role="dialog"]')) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((isOpen) => !isOpen)}
        aria-expanded={open}
        aria-controls={panelId}
        className={cn(secondaryButtonClass, "min-w-11 px-3", open && "bg-line text-ink")}
      >
        <SlidersHorizontal className="size-4" aria-hidden />
        <span className="sr-only sm:not-sr-only">View</span>
        {isFiltered && (
          <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-accent xl:hidden">
            <span className="sr-only">(filters on)</span>
          </span>
        )}
      </button>

      {open && (
        // The heights taken off are the header's and this row's, plus a gap at the bottom of the screen.
        <div
          id={panelId}
          className={cn(menuPanelClass, "absolute right-0 top-full z-50 mt-2 max-h-[calc(100dvh-14rem)] w-60 overflow-y-auto md:max-h-[calc(100dvh-10.5rem)]")}
        >
          {/* What the row has no room for. */}
          <div className="mb-2 space-y-2 empty:hidden xl:hidden">{filters}</div>
          <div className="mb-2 md:hidden">
            <p className={cn(fieldLabelClass, "px-3 pt-2")}>Sort</p>
            {sortSelect}
            <p className={cn(fieldLabelClass, "mt-2 px-3 pt-2")} id={`${panelId}-layout`}>
              Layout
            </p>
            <div role="group" aria-labelledby={`${panelId}-layout`} className="grid grid-cols-2 gap-1">
              <LayoutChoices viewMode={viewMode} onViewModeChange={onViewModeChange} />
            </div>
          </div>

          <p className={cn(fieldLabelClass, "px-3 pt-2")} id={`${panelId}-size`}>
            Games per page
          </p>
          <div role="group" aria-labelledby={`${panelId}-size`} className="grid grid-cols-3 gap-1">
            {PAGE_SIZES.map((size) => (
              <button
                key={size}
                type="button"
                aria-pressed={limit === size}
                onClick={() => onPageSizeChange(size)}
                className={choiceClass(limit === size)}
              >
                {size}
              </button>
            ))}
          </div>

          <div className="mt-2 hidden border-t border-line px-3 pb-1.5 pt-3 [@media(hover:hover)]:block">
            <p className={fieldLabelClass}>Shortcuts</p>
            <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-xs text-muted">
              {SHORTCUTS.map(({ keys, action }) => (
                <div key={action} className="contents">
                  <dt className="flex items-center gap-1">
                    {keys.map((key, i) => (
                      <span key={key} className="flex items-center gap-1">
                        {i > 0 && <span>–</span>}
                        <kbd className="min-w-5 rounded-lg border border-line px-1.5 text-center font-sans leading-5 text-ink">{key}</kbd>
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
  filters,
  isFiltered,
}: SubNavigationProps) {
  const changeSort = (value: string) => {
    const choice = SORT_CHOICES.find((option) => option.value === value);
    if (choice) onSortBy(choice.sort, choice.order);
  };

  const sortSelect = (
    <NavSelect ariaLabel="Sort collection" value={`${sort}-${order}`} options={SORT_CHOICES} onChange={changeSort} className="md:w-28" />
  );

  return (
    <div className="border-b border-line bg-canvas">
      <div className={cn(pageWidthClass, "flex h-15 items-center justify-between gap-4 md:h-18")}>
        <StatusFilters statusFilter={statusFilter} onFilterByStatus={onFilterByStatus} />

        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden items-center gap-2 xl:flex">{filters}</div>
          <div className="hidden items-center gap-2 md:flex">
            <span className="hidden text-xs text-muted lg:inline" aria-hidden>
              Sort
            </span>
            {sortSelect}
            <div role="group" aria-label="Layout" className="flex gap-1">
              <LayoutChoices viewMode={viewMode} onViewModeChange={onViewModeChange} iconOnly />
            </div>
          </div>
          <ViewMenu
            viewMode={viewMode}
            onViewModeChange={onViewModeChange}
            limit={limit}
            onPageSizeChange={onPageSizeChange}
            filters={filters}
            isFiltered={isFiltered}
            sortSelect={sortSelect}
          />
        </div>
      </div>
    </div>
  );
}
