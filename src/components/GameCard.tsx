import { motion } from "motion/react";
import { Star, X } from "lucide-react";
import { Game, ViewMode } from "../types";
import { getRatingColor, isRated, UNRATED_COLOR } from "../lib/rating";
import { RatingBadge } from "./RatingBadge";
import { getHighResCoverUrl } from "../lib/coverUrl";
import { cn } from "../lib/utils";

interface GameCardProps { 
  game: Game; 
  mode: ViewMode; 
  onEdit: () => void; 
  onDelete: () => void | Promise<void>;
}

function GameNotes({
  notes,
  className,
  truncate = false,
}: {
  notes: string;
  className?: string;
  truncate?: boolean;
}) {
  if (!notes.trim()) return null;

  return (
    <p className={className} title={truncate ? notes : undefined}>
      {notes}
    </p>
  );
}

export function GameCard({ 
  game, 
  mode, 
  onEdit, 
  onDelete 
}: GameCardProps) {
  const isList = mode === "list";

  return (
    <motion.div
      layout={false}
      whileHover={isList ? undefined : { y: -4 }}
      transition={{ duration: 0.2 }}
      className={cn(
        "group",
        isList
          ? "flex items-center gap-6 bg-white/[0.02] border border-white/5 hover:bg-white/[0.05] p-3 px-6 rounded-lg"
          : "cursor-pointer"
      )}
    >
      {isList ? (
        <>
          <div className="flex items-center gap-6 min-w-0 flex-shrink-0">
            <button
              type="button"
              onClick={onEdit}
              className="w-10 h-12 bg-gray-900 rounded border border-white/5 overflow-hidden flex-shrink-0 cursor-pointer hover:border-white/20 transition-colors"
              aria-label={`Edit ${game.title}`}
            >
              {game.coverUrl ? (
                <img src={getHighResCoverUrl(game.coverUrl)!} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[8px] text-white/20 uppercase font-black text-center p-1">Vault</div>
              )}
            </button>
            <div className="min-w-0">
              <h3 className="font-bold text-sm tracking-tight truncate">{game.title}</h3>
              <div className="flex items-center gap-3 mt-0.5">
                <span className="text-[10px] text-gray-500 uppercase tracking-tighter font-medium">{game.releaseYear || "N/A"}</span>
                <div className="flex items-center gap-1">
                  <Star
                    className="w-2.5 h-2.5 opacity-60"
                    style={{
                      fill: isRated(game.rating) ? getRatingColor(game.rating) : UNRATED_COLOR,
                      color: isRated(game.rating) ? getRatingColor(game.rating) : UNRATED_COLOR,
                    }}
                  />
                  <span
                    className="text-[10px] font-bold uppercase tracking-wide"
                    style={{ color: isRated(game.rating) ? getRatingColor(game.rating) : UNRATED_COLOR }}
                  >
                    {isRated(game.rating) ? `${game.rating}/10` : "Not Rated"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <GameNotes
            notes={game.notes}
            truncate
            className="flex-1 min-w-0 max-w-xl overflow-hidden text-ellipsis whitespace-nowrap text-[11px] text-gray-400 italic pl-2 border-l border-white/5"
          />

          <div className="ml-auto flex items-center gap-4 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
            <button type="button" onClick={onEdit} className="text-[10px] uppercase font-bold tracking-widest text-gray-400 hover:text-white underline underline-offset-4">Edit</button>
            <button type="button" onClick={onDelete} className="text-[10px] uppercase font-bold tracking-widest text-red-900/60 hover:text-red-500 transition-colors">Delete</button>
          </div>
        </>
      ) : (
        <>
          <div className="relative mb-4 group/cover">
            <button
              type="button"
              onClick={onEdit}
              aria-label={`Edit ${game.title}`}
              className="relative block w-full aspect-[3/4] bg-gray-900 rounded-xl overflow-hidden border border-white/5 shadow-2xl transition-transform text-left hover:border-white/20"
            >
              {game.coverUrl ? (
                <img src={getHighResCoverUrl(game.coverUrl)!} alt="" className="w-full h-full object-cover transition-transform duration-700 group-hover/cover:scale-105" referrerPolicy="no-referrer" />
              ) : (
                <div className="w-full h-full flex items-center justify-center uppercase tracking-[0.2em] font-black text-white/5 text-xl rotate-12">Vault</div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent group-hover/cover:via-black/40 transition-all pointer-events-none" />
              
              <div className="absolute top-3 left-3 pointer-events-none">
                <RatingBadge rating={game.rating} />
              </div>

              <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover/cover:opacity-100 transition-opacity bg-black/40 backdrop-blur-[2px] pointer-events-none">
                <span className="text-[10px] uppercase font-bold tracking-widest text-white/90">
                  Edit
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={onDelete}
              aria-label={`Delete ${game.title}`}
              className="absolute top-3 right-3 text-white/20 hover:text-red-500 opacity-0 group-hover/cover:opacity-100 transition-all p-1 z-10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <h3 className="font-bold text-sm tracking-tight transition-colors group-hover:text-white">{game.title}</h3>
          <p className="text-[10px] text-gray-500 uppercase tracking-tighter mt-1">{game.releaseYear || "N/A"}</p>
          <GameNotes
            notes={game.notes}
            className="mt-3 text-[11px] text-gray-400 italic leading-relaxed whitespace-pre-wrap break-words"
          />
        </>
      )}
    </motion.div>
  );
}
