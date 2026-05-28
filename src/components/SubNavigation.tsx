import { Grid2X2, List } from "lucide-react";
import { cn } from "../lib/utils";
import { ViewMode, SortOption, SortOrder, StatusFilter } from "../types";
import { STATUS_FILTERS } from "../lib/gameStatus";
import { NavSelect } from "./NavSelect";

interface SubNavigationProps {
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  sort: SortOption;
  order: SortOrder;
  setSort: (sort: SortOption) => void;
  setOrder: (order: SortOrder) => void;
  setPage: (val: number) => void;
  limit: number;
  setLimit: (val: number) => void;
  statusFilter: StatusFilter;
  setStatusFilter: (filter: StatusFilter) => void;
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
  setViewMode,
  sort,
  order,
  setSort,
  setOrder,
  setPage,
  limit,
  setLimit,
  statusFilter,
  setStatusFilter,
}: SubNavigationProps) {
  return (
    <div className="sticky top-[7.25rem] z-40 border-b border-white/5 bg-[#0a0a0a] md:top-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        <div className="flex flex-col gap-3 py-3 md:h-14 md:flex-row md:items-center md:justify-between md:gap-4 md:py-0">
          <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-4 overflow-x-auto text-[10px] font-semibold uppercase tracking-widest text-gray-400 sm:gap-6 md:gap-8">
            {STATUS_FILTERS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.value);
                  setPage(1);
                }}
                className={cn(
                  "shrink-0 whitespace-nowrap pb-1 transition-colors",
                  statusFilter === tab.value
                    ? "border-b-2 border-white text-white"
                    : "hover:text-white"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="no-scrollbar flex shrink-0 items-center gap-2 overflow-x-auto sm:gap-3">
            <div className="flex shrink-0 rounded-lg border border-white/10 bg-white/5 p-1">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={cn(
                  "rounded-md px-2.5 py-1 transition-all sm:px-3",
                  viewMode === "grid" ? "bg-white/10 text-white" : "text-gray-500 hover:text-white"
                )}
                aria-label="Grid view"
              >
                <Grid2X2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={cn(
                  "rounded-md px-2.5 py-1 transition-all sm:px-3",
                  viewMode === "list" ? "bg-white/10 text-white" : "text-gray-500 hover:text-white"
                )}
                aria-label="List view"
              >
                <List className="h-4 w-4" />
              </button>
            </div>

            <NavSelect
              ariaLabel="Items per page"
              value={String(limit)}
              options={LIMIT_OPTIONS}
              onChange={(value) => {
                setLimit(Number(value));
                setPage(1);
              }}
              className="min-w-[5.5rem] sm:min-w-[6.5rem]"
            />

            <NavSelect
              ariaLabel="Sort collection"
              value={`${sort}-${order}`}
              options={SORT_OPTIONS}
              onChange={(value) => {
                const [newSort, newOrder] = value.split("-");
                setSort(newSort as SortOption);
                setOrder(newOrder as SortOrder);
              }}
              className="min-w-[5rem] sm:min-w-[6rem]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
