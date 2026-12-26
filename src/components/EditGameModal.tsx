import { VaultedClientError } from "../lib/vaultedClient";
import { useState, useEffect } from "react";
import { Game, GameChanges, GameStatus, NOTES_MAX_LENGTH } from "../types";
import { cn } from "../lib/utils";
import { getHighResCoverUrl } from "../lib/coverUrl";
import { getRatingTextColor, isRated } from "../lib/rating";
import { formatRating, formatReleaseYear } from "../lib/format";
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
  const [status, setStatus] = useState<GameStatus>(game.status);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRating(isRated(game.rating) ? game.rating : null);
    setNotes(game.notes.slice(0, NOTES_MAX_LENGTH));
    setStatus(game.status);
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
    <Modal isOpen={isOpen} onClose={onClose} className="flex max-h-[90vh] max-w-2xl flex-col sm:max-w-3xl">
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto sm:flex-row sm:overflow-hidden">
        <aside className="flex shrink-0 items-center gap-4 border-b border-white/5 bg-raised p-5 sm:w-56 sm:flex-col sm:items-stretch sm:border-b-0 sm:border-r sm:p-6">
          <div className="aspect-[3/4] w-16 shrink-0 overflow-hidden rounded-lg bg-white/5 sm:w-full">
            {game.coverUrl ? (
              <img
                src={getHighResCoverUrl(game.coverUrl)!}
                alt=""
                width={176}
                height={235}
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
          <div className="min-w-0 flex-1">
            <ModalTitle className="line-clamp-3 text-lg font-bold normal-case leading-snug tracking-tight text-ink">
              {game.title}
            </ModalTitle>
            <p className="mt-1 text-xs text-subtle tabular-nums">{formatReleaseYear(game.releaseYear)}</p>
            <p
              className="mt-3 hidden text-xs font-black tabular-nums sm:block"
              style={{ color: getRatingTextColor(rating) }}
            >
              {formatRating(rating)}
            </p>
          </div>
          <ModalCloseButton onClose={onClose} className="sm:hidden" />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col sm:min-h-0">
          <div className="hidden shrink-0 justify-end px-4 pt-4 sm:flex">
            <ModalCloseButton onClose={onClose} className="m-0" />
          </div>

          <div className="flex-1 space-y-7 p-5 sm:overflow-y-auto sm:px-8 sm:pb-6 sm:pt-0">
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
                className="min-h-[120px] w-full resize-none rounded-lg border border-white/10 bg-white/5 p-3.5 text-sm leading-relaxed text-gray-200 transition-colors focus:border-white/30"
              />
            </div>

            {error && <FormError>{error}</FormError>}
          </div>

          <div className="flex shrink-0 gap-3 border-t border-white/5 px-5 py-4 sm:px-8">
            <button type="button" onClick={onClose} className={cn(secondaryButtonClass, "flex-1 rounded-lg")}>
              Cancel
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleSave}
              className={cn(primaryButtonClass, "flex-1 rounded-lg")}
            >
              {isSubmitting ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
