import { Library, Plus } from "lucide-react";
import { DEFAULT_PAGE_SIZE, Game, GameChanges, StatusFilter, ViewMode } from "../types";
import type { QuickChangeOptions } from "../lib/useQuickChanges";
import { STATUS_FILTERS } from "../lib/gameStatus";
import { GameCard } from "./GameCard";
import { primaryButtonClass } from "./controlStyles";
import { cn } from "../lib/utils";

interface GameGridProps {
  loading: boolean;
  games: Game[];
  viewMode: ViewMode;
  isLoggedIn: boolean;
  search: string;
  statusFilter: StatusFilter;
  /** Whether a Platform or Genre filter is on. */
  isFiltered: boolean;
  onClearFilters: () => void;
  onEdit: (game: Game) => void;
  onRemove: (game: Game) => void;
  onQuickChange: (game: Game, changes: GameChanges, options?: QuickChangeOptions) => void;
  onReleaseHold: (game: Game) => void;
  onAddClick: () => void;
}

// Two, three, four and six columns: every page size fills complete rows of each.
const layoutClass: Record<ViewMode, string> = {
  grid: "grid grid-cols-2 gap-x-4 gap-y-7 pb-12 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4 xl:grid-cols-6",
  list: "divide-y divide-line pb-12",
};

const emptyActionClass = cn(primaryButtonClass, "mt-6");

function emptyMessage({
  isLoggedIn,
  search,
  statusFilter,
  isFiltered,
}: Pick<GameGridProps, "isLoggedIn" | "search" | "statusFilter" | "isFiltered">) {
  if (!isLoggedIn) {
    return { title: "Log in to see your collection", hint: "Your games, ratings and notes are saved to your account.", canAdd: false };
  }
  const query = search.trim();
  if (isFiltered) {
    return {
      title: query ? `No games match "${query}" and your filters` : "No games match your filters",
      hint: "Your Platform and Genre filters may be hiding games.",
      canAdd: false,
    };
  }
  if (query) {
    return { title: `No games match "${query}"`, hint: "Try a shorter title or clear the search.", canAdd: false };
  }
  if (statusFilter !== "all") {
    const label = STATUS_FILTERS.find((f) => f.value === statusFilter)?.label ?? statusFilter;
    return { title: `Nothing marked ${label} yet.`, hint: "Change a game's status from its card, or add a new one.", canAdd: false };
  }
  return { title: "Your collection is empty.", hint: "Search the catalog for a game you're playing, finished or want to play.", canAdd: true };
}

export function GameGrid({
  loading,
  games,
  viewMode,
  isLoggedIn,
  search,
  statusFilter,
  isFiltered,
  onClearFilters,
  onEdit,
  onRemove,
  onQuickChange,
  onReleaseHold,
  onAddClick,
}: GameGridProps) {
  if (loading) {
    return (
      <div role="status">
        <span className="sr-only">Loading your games…</span>
        <div className={cn(layoutClass[viewMode], "animate-pulse")} aria-hidden>
          {Array.from({ length: DEFAULT_PAGE_SIZE }, (_, i) =>
            viewMode === "grid" ? (
              <div key={i}>
                <div className="aspect-[3/4] rounded-lg bg-surface" />
                <div className="mt-3 h-4 w-3/4 rounded-lg bg-surface" />
                <div className="mt-2 h-3 w-1/2 rounded-lg bg-surface" />
              </div>
            ) : (
              <div key={i} className="flex items-center gap-4 py-3">
                <div className="h-16 w-12 rounded-lg bg-surface" />
                <div className="h-4 w-48 rounded-lg bg-surface" />
              </div>
            )
          )}
        </div>
      </div>
    );
  }

  if (!games || games.length === 0) {
    const { title, hint, canAdd } = emptyMessage({ isLoggedIn, search, statusFilter, isFiltered });
    return (
      <div className="flex flex-col items-center px-6 py-20 text-center sm:py-28">
        <Library className="size-8 text-muted" strokeWidth={1.75} aria-hidden />
        <p className="mt-4 text-base font-semibold text-ink">{title}</p>
        <p className="mt-1.5 max-w-xs text-balance text-sm text-muted">{hint}</p>
        {isLoggedIn && isFiltered && (
          <button type="button" onClick={onClearFilters} className={emptyActionClass}>
            Clear filters
          </button>
        )}
        {canAdd && (
          <button
            type="button"
            onClick={onAddClick}
            className={emptyActionClass}
          >
            <Plus className="size-4" strokeWidth={2.75} aria-hidden />
            Add your first Game
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={layoutClass[viewMode]}>
      {games.map((game) => (
        <GameCard
          key={game._id}
          game={game}
          mode={viewMode}
          onEdit={() => onEdit(game)}
          onRemove={() => onRemove(game)}
          onQuickChange={(changes, options) => onQuickChange(game, changes, options)}
          onReleaseHold={() => onReleaseHold(game)}
        />
      ))}
    </div>
  );
}
