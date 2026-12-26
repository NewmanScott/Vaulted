import { Library, Loader2 } from "lucide-react";
import { Game, StatusFilter, ViewMode } from "../types";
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
  onEdit: (game: Game) => void;
  onDelete: (game: Game) => void;
}

function emptyMessage({ isLoggedIn, search, statusFilter }: Pick<GameGridProps, "isLoggedIn" | "search" | "statusFilter">) {
  if (!isLoggedIn) {
    return { title: "Log in to see your collection", hint: "Your games, ratings and notes are saved to your account." };
  }
  const query = search.trim();
  if (query) {
    return { title: `No games match "${query}"`, hint: "Try a shorter title or clear the search." };
  }
  if (statusFilter !== "all") {
    const label = STATUS_FILTERS.find((f) => f.value === statusFilter)?.label ?? statusFilter;
    return { title: `Nothing marked ${label} yet.`, hint: "Change a game's status from its card, or add a new one." };
  }
  return { title: "Your collection is empty.", hint: "Use + Add Game to search for your first one." };
}

export function GameGrid({ loading, games, viewMode, isLoggedIn, search, statusFilter, onEdit, onDelete }: GameGridProps) {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-32 text-subtle" role="status">
        <Loader2 className="size-8 animate-spin" aria-hidden />
        <p className="text-xs">Loading your games…</p>
      </div>
    );
  }

  if (!games || games.length === 0) {
    const { title, hint } = emptyMessage({ isLoggedIn, search, statusFilter });
    return (
      <div className="flex flex-col items-center rounded-xl border border-dashed border-white/15 px-6 py-20 text-center sm:py-28">
        <Library className="size-6 text-subtle" strokeWidth={1.75} aria-hidden />
        <p className="mt-4 text-[15px] font-semibold text-ink">{title}</p>
        <p className="mt-1.5 max-w-xs text-[13px] leading-relaxed text-subtle">{hint}</p>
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
        />
      ))}
    </div>
  );
}
