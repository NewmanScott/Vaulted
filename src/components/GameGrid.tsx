import { Library, Loader2, Plus } from "lucide-react";
import { Game, GameChanges, StatusFilter, ViewMode } from "../types";
import type { QuickChangeOptions } from "../lib/useQuickChanges";
import { STATUS_FILTERS } from "../lib/gameStatus";
import { GameCard } from "./GameCard";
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
  onDelete: (game: Game) => void;
  onQuickChange: (game: Game, changes: GameChanges, options?: QuickChangeOptions) => void;
  onReleaseHold: (game: Game) => void;
  onAddClick: () => void;
}

const emptyActionClass =
  "mt-6 inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-white px-5 text-xs font-bold uppercase tracking-widest text-black transition-colors hover:bg-gray-200";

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
  onDelete,
  onQuickChange,
  onReleaseHold,
  onAddClick,
}: GameGridProps) {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-32 text-subtle" role="status">
        <Loader2 className="size-8 animate-spin" aria-hidden />
        <p className="text-xs">Loading your games…</p>
      </div>
    );
  }

  if (!games || games.length === 0) {
    const { title, hint, canAdd } = emptyMessage({ isLoggedIn, search, statusFilter, isFiltered });
    return (
      <div className="flex flex-col items-center rounded-xl border border-dashed border-white/15 px-6 py-20 text-center sm:py-28">
        <Library className="size-6 text-subtle" strokeWidth={1.75} aria-hidden />
        <p className="mt-4 text-[15px] font-semibold text-ink">{title}</p>
        <p className="mt-1.5 max-w-xs text-[13px] leading-relaxed text-subtle">{hint}</p>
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
            <Plus className="size-3.5" strokeWidth={2.75} aria-hidden />
            Add your first Game
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "grid pb-12",
        viewMode === "grid"
          ? "grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3"
          : "grid-cols-1 gap-3",
      )}
    >
      {games.map((game) => (
        <GameCard
          key={game._id}
          game={game}
          mode={viewMode}
          onEdit={() => onEdit(game)}
          onDelete={() => onDelete(game)}
          onQuickChange={(changes, options) => onQuickChange(game, changes, options)}
          onReleaseHold={() => onReleaseHold(game)}
        />
      ))}
    </div>
  );
}
