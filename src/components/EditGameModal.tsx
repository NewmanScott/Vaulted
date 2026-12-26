import { VaultedClientError } from "../lib/vaultedClient";
import { useState, useEffect } from "react";
import { Game, GameChanges, GameStatus, NOTES_MAX_LENGTH } from "../types";
import { cn } from "../lib/utils";
import { getHighResCoverUrl } from "../lib/coverUrl";
import { isRated } from "../lib/rating";
import { formatReleaseYear } from "../lib/format";
import { StatusSelector } from "./StatusSelector";
import { RatingSelector } from "./RatingSelector";
import {
  FormError,
  Modal,
  ModalCloseButton,
  ModalTitle,
  fieldLabelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "./Modal";

interface EditGameModalProps {
  game: Game;
  isOpen: boolean;
  onClose: () => void;
  /** Rejects with a user-facing message when the changes can't be saved. */
  onUpdate: (id: string, changes: GameChanges) => Promise<void>;
}

export function EditGameModal({ game, isOpen, onClose, onUpdate }: EditGameModalProps) {
  const [rating, setRating] = useState<number | null>(isRated(game.rating) ? game.rating : null);
  const [notes, setNotes] = useState(game.notes.slice(0, NOTES_MAX_LENGTH));
  const [status, setStatus] = useState<GameStatus>(game.status ?? "playing");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRating(isRated(game.rating) ? game.rating : null);
    setNotes(game.notes.slice(0, NOTES_MAX_LENGTH));
    setStatus(game.status ?? "playing");
    setError(null);
  }, [game._id, game.rating, game.notes, game.status]);

  const handleSave = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      await onUpdate(game._id, { rating, notes, status });
    } catch (err) {
      setError(err instanceof VaultedClientError ? err.message : "Your changes weren't saved. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const atLimit = notes.length >= NOTES_MAX_LENGTH;

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="max-w-2xl max-h-[90vh] overflow-y-auto">
      <div className="p-6 sm:p-10">
        <div className="mb-8 flex items-start gap-5 sm:mb-10 sm:gap-8">
          <div className="h-28 w-20 shrink-0 overflow-hidden rounded-lg border border-white/5 bg-raised">
            {game.coverUrl ? (
              <img
                src={getHighResCoverUrl(game.coverUrl)!}
                alt=""
                width={80}
                height={112}
                decoding="async"
                className="h-full w-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center p-1 text-center text-[9px] font-bold uppercase text-subtle">
                No cover
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1 self-center">
            <ModalTitle className="mb-1 text-xl normal-case tracking-tight text-white">{game.title}</ModalTitle>
            <p className="text-[10px] font-black uppercase tracking-widest text-subtle tabular-nums">
              {formatReleaseYear(game.releaseYear)}
            </p>
          </div>
          <ModalCloseButton onClose={onClose} />
        </div>

        <div className="space-y-8">
          <fieldset>
            <legend className={fieldLabelClass}>Rating</legend>
            <RatingSelector rating={rating} onChange={setRating} />
          </fieldset>

          <fieldset>
            <legend className={fieldLabelClass}>Status</legend>
            <StatusSelector value={status} onChange={setStatus} />
          </fieldset>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <label htmlFor="edit-notes" className={cn(fieldLabelClass, "mb-0")}>
                Notes
              </label>
              <span
                id="edit-notes-count"
                className={cn("text-[10px] font-bold tabular-nums", atLimit ? "text-warn" : "text-subtle")}
              >
                {notes.length}/{NOTES_MAX_LENGTH}
              </span>
            </div>
            <textarea
              id="edit-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value.slice(0, NOTES_MAX_LENGTH))}
              maxLength={NOTES_MAX_LENGTH}
              aria-describedby="edit-notes-count"
              placeholder="What did you think of it?"
              className="min-h-[140px] w-full resize-none rounded-xl border border-white/10 bg-white/5 p-4 text-sm leading-relaxed text-gray-200 transition-colors focus:border-white/30"
            />
          </div>

          {error && <FormError>{error}</FormError>}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:gap-4">
            <button type="button" onClick={onClose} className={cn(secondaryButtonClass, "flex-1")}>
              Cancel
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleSave}
              className={cn(primaryButtonClass, "flex-1")}
            >
              {isSubmitting ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
