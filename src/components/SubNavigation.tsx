import { Grid2X2, List } from "lucide-react";
import { cn } from "../lib/utils";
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

const LIMIT_OPTIONS = [
  { value: "10", label: "10 / pg" },
  { value: "50", label: "50 / pg" },
  { value: "100", label: "100 / pg" },
];

const SORT_OPTIONS = [
  { value: "addedAt-desc", label: "Recent" },
  { value: "addedAt-asc", label: "Oldest" },
  { value: "rating-desc", label: "Rating" },
  { value: "title-asc", label: "A–Z" },
];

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
  return (
    <div className="border-b border-white/5 bg-canvas">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        <div className="flex flex-col gap-3 py-3 md:flex-row md:items-center md:justify-between md:gap-4">
          <div className="no-scrollbar flex min-w-0 max-w-full items-center gap-0.5 self-start overflow-x-auto rounded-lg border border-white/10 bg-white/5 p-0.5 md:self-auto" role="group" aria-label="Filter by status">
            {STATUS_FILTERS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                aria-pressed={statusFilter === tab.value}
                onClick={() => onFilterByStatus(tab.value)}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-md px-3 text-xs font-semibold transition-colors",
                  statusFilter === tab.value
                    ? "bg-white/10 text-white"
                    : "text-muted hover:text-white"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="no-scrollbar flex shrink-0 items-center gap-2 overflow-x-auto sm:gap-3">
            <div className="flex items-center gap-2">
              <span className="hidden text-xs text-subtle lg:inline">Show</span>
              <NavSelect
                ariaLabel="Items per page"
                value={String(limit)}
                options={LIMIT_OPTIONS}
                onChange={(value) => onPageSizeChange(Number(value))}
                className="min-w-[5.5rem] sm:min-w-[6.5rem]"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden text-xs text-subtle lg:inline">Sort</span>
              <NavSelect
                ariaLabel="Sort collection"
                value={`${sort}-${order}`}
                options={SORT_OPTIONS}
                onChange={(value) => {
                  const [newSort, newOrder] = value.split("-");
                  onSortBy(newSort as SortOption, newOrder as SortOrder);
                }}
                className="min-w-[5rem] sm:min-w-[6rem]"
              />
            </div>

            <span className="h-5 w-px shrink-0 bg-white/10" aria-hidden />

            <div className="flex shrink-0 rounded-lg border border-white/10 bg-white/5 p-0.5" role="group" aria-label="Layout">
              <button
                type="button"
                aria-pressed={viewMode === "grid"}
                onClick={() => onViewModeChange("grid")}
                className={cn(
                  "inline-flex size-11 items-center justify-center rounded-md transition-colors",
                  viewMode === "grid" ? "bg-white/10 text-white" : "text-subtle hover:text-white"
                )}
                aria-label="Grid view"
              >
                <Grid2X2 className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "list"}
                onClick={() => onViewModeChange("list")}
                className={cn(
                  "inline-flex size-11 items-center justify-center rounded-md transition-colors",
                  viewMode === "list" ? "bg-white/10 text-white" : "text-subtle hover:text-white"
                )}
                aria-label="List view"
              >
                <List className="size-4" aria-hidden />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
