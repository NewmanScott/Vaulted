import { useState, useEffect } from "react";
import { motion } from "motion/react";
import { Game, GameStatus, NOTES_MAX_LENGTH } from "../types";
import { cn } from "../lib/utils";
import { getHighResCoverUrl } from "../lib/coverUrl";
import { isRated } from "../lib/rating";
import { StatusSelector } from "./StatusSelector";
import { RatingSelector } from "./RatingSelector";

interface EditGameModalProps {
  game: Game;
  isOpen: boolean;
  onClose: () => void;
  onUpdate: (id: string, u: Partial<Game>) => void;
}

export function EditGameModal({ game, isOpen, onClose, onUpdate }: EditGameModalProps) {
  const [rating, setRating] = useState<number | null>(isRated(game.rating) ? game.rating : null);
  const [notes, setNotes] = useState(game.notes.slice(0, NOTES_MAX_LENGTH));
  const [status, setStatus] = useState<GameStatus>(game.status ?? "playing");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleNotesChange = (value: string) => {
    setNotes(value.slice(0, NOTES_MAX_LENGTH));
  };

  useEffect(() => {
    setRating(isRated(game.rating) ? game.rating : null);
    setNotes(game.notes.slice(0, NOTES_MAX_LENGTH));
    setStatus(game.status ?? "playing");
  }, [game._id, game.rating, game.notes, game.status]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/95 backdrop-blur-sm"
      />
      <motion.div 
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        className="relative bg-[#0f0f0f] border border-white/10 w-full max-w-2xl rounded-2xl overflow-hidden shadow-[0_0_100px_rgba(0,0,0,1)]"
      >
        <div className="p-10">
          <div className="flex items-center gap-8 mb-10">
            <div className="w-20 h-28 bg-gray-900 rounded-lg border border-white/5 overflow-hidden flex-shrink-0 shadow-2xl">
              {game.coverUrl ? (
                <img src={getHighResCoverUrl(game.coverUrl)!} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[8px] text-white/10 font-bold p-1 text-center uppercase">No Img</div>
              )}
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-tight text-white mb-1">{game.title}</h2>
              <p className="text-gray-500 text-[10px] uppercase font-black tracking-widest">{game.releaseYear || "N/A"}</p>
            </div>
          </div>

          <div className="space-y-8">
            <div>
              <label className="block text-[10px] uppercase font-black tracking-[0.2em] text-gray-500 mb-4">Integrity Rating</label>
              <RatingSelector rating={rating} onChange={setRating} />
            </div>

            <div>
              <label className="block text-[10px] uppercase font-black tracking-[0.2em] text-gray-500 mb-4">Status</label>
              <StatusSelector value={status} onChange={setStatus} />
            </div>

            <div>
              <div className="flex items-center justify-between mb-4">
                <label className="block text-[10px] uppercase font-black tracking-[0.2em] text-gray-500">Notes</label>
                <span className={cn(
                  "text-[10px] font-bold tabular-nums",
                  notes.length >= NOTES_MAX_LENGTH ? "text-amber-400" : "text-gray-600"
                )}>
                  {notes.length}/{NOTES_MAX_LENGTH}
                </span>
              </div>
              <textarea 
                value={notes}
                onChange={(e) => handleNotesChange(e.target.value)}
                maxLength={NOTES_MAX_LENGTH}
                placeholder="Your thoughts on this game..."
                className="w-full bg-white/5 border border-white/10 rounded-xl p-4 text-[13px] text-gray-300 focus:outline-none focus:border-white/30 transition-all min-h-[140px] resize-none leading-relaxed font-light italic"
              />
            </div>

            <div className="flex gap-4 pt-4">
              <button 
                onClick={onClose}
                className="flex-1 py-3 bg-white/5 text-[10px] uppercase font-black tracking-widest text-gray-400 hover:text-white transition-colors rounded-full border border-white/5"
              >
                Cancel
              </button>
              <button 
                disabled={isSubmitting}
                onClick={async () => {
                  setIsSubmitting(true);
                  await onUpdate(game._id, { rating, notes, status });
                  setIsSubmitting(false);
                }}
                className="flex-1 py-3 bg-white text-black text-[10px] font-black uppercase tracking-widest rounded-full hover:bg-gray-200 transition-colors shadow-lg"
              >
                {isSubmitting ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
