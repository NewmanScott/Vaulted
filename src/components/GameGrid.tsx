import { Loader2 } from "lucide-react";
import { Game, ViewMode } from "../types";
import { GameCard } from "./GameCard";
import { cn } from "../lib/utils";

interface GameGridProps {
  loading: boolean;
  games: Game[];
  viewMode: ViewMode;
  onEdit: (game: Game) => void;
  onDelete: (id: string) => void;
}

export function GameGrid({ 
  loading, 
  games, 
  viewMode, 
  onEdit, 
  onDelete 
}: GameGridProps) {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-32 opacity-50">
        <Loader2 className="w-8 h-8 animate-spin mb-4" />
        <p className="text-[10px] uppercase tracking-widest font-bold">Syncing Collection</p>
      </div>
    );
  }

  if (!games || games.length === 0) {
    return (
      <div className="text-center py-32 border border-white/10 rounded-3xl bg-[#0f0f0f]">
        <p className="text-gray-500 uppercase tracking-widest text-[10px]">No data in vault</p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "grid gap-8 pb-12 transition-[gap] duration-300 ease-out",
        viewMode === "grid"
          ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
          : "grid-cols-1"
      )}
    >
      {games.map((game) => (
        <GameCard 
          key={game._id} 
          game={game} 
          mode={viewMode} 
          onEdit={() => onEdit(game)}
          onDelete={() => onDelete(game._id)}
        />
      ))}
    </div>
  );
}
