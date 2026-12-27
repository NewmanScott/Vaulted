import { VaultedClientError } from "../lib/vaultedClient";
import { useState, useEffect, useId, useRef } from "react";
import { ChevronDown } from "lucide-react";
import { Game, GameChanges, GameDates, GameStatus, NOTES_MAX_LENGTH } from "../types";
import { cn } from "../lib/utils";
import { getHighResCoverUrl } from "../lib/coverUrl";
import { getRatingTextColor, isRated } from "../lib/rating";
import { datesAfterStatusChange, localToday } from "../lib/gameDates";
import { formatRating, formatReleaseYear } from "../lib/format";
import { StatusSelector } from "./StatusSelector";
import { RatingSelector } from "./RatingSelector";
import { NoCover } from "./NoCover";
import {
  FormError,
  Modal,
  ModalCloseButton,
  ModalTitle,
  fieldInputClass,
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

/** The form's starting values, from the Game as saved. */
function savedValues(game: Game) {
  return {
    rating: isRated(game.rating) ? game.rating : null,
    notes: game.notes.slice(0, NOTES_MAX_LENGTH),
    status: game.status,
    startedOn: game.startedOn,
    finishedOn: game.finishedOn,
    platformId: game.platformId,
  };
}

const DATE_FIELDS: { key: keyof GameDates; label: string }[] = [
  { key: "startedOn", label: "Started" },
  { key: "finishedOn", label: "Finished" },
];

export function EditGameModal({ game, isOpen, onClose, onUpdate }: EditGameModalProps) {
  const saved = savedValues(game);
  const [rating, setRating] = useState<number | null>(saved.rating);
  const [notes, setNotes] = useState(saved.notes);
  const [status, setStatus] = useState<GameStatus>(saved.status);
  const [platformId, setPlatformId] = useState<number | null>(saved.platformId);
  /** Dates the user cleared before picking a Status here: empty, so the new Status may fill them in. */
  const [clearedDates, setClearedDates] = useState<Partial<GameDates>>({});
  /** Dates the user has set here. They win over what Status sets; the others follow it. */
  const [editedDates, setEditedDates] = useState<Partial<GameDates>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const discardPromptId = useId();
  const ratingLabelId = useId();
  const dateInputs = useRef<Partial<Record<keyof GameDates, HTMLInputElement | null>>>({});
  const keepEditingRef = useRef<HTMLButtonElement>(null);
  /** Where focus was when the user tried to close, to go back to if they keep editing. */
  const focusBeforePrompt = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const values = savedValues(game);
    setRating(values.rating);
    setNotes(values.notes);
    setStatus(values.status);
    setPlatformId(values.platformId);
    setClearedDates({});
    setEditedDates({});
    setError(null);
    setConfirmingDiscard(false);
  }, [game._id, game.rating, game.notes, game.status, game.startedOn, game.finishedOn, game.platformId]);

  // Worked out from the saved Game each time, so a mis-tapped Status leaves nothing behind.
  const dates: GameDates = {
    ...datesAfterStatusChange({ ...saved, ...clearedDates }, status, localToday()),
    ...editedDates,
  };

  const changeStatus = (next: GameStatus) => {
    if (next === status) return;
    const cleared = { ...clearedDates };
    const edited = { ...editedDates };
    for (const { key } of DATE_FIELDS) {
      if (edited[key] === null) {
        cleared[key] = null;
        delete edited[key];
      }
    }
    // Leaving Complete clears Finished, even one typed here.
    if (status === "complete") delete edited.finishedOn;
    setClearedDates(cleared);
    setEditedDates(edited);
    setStatus(next);
  };

  /** The date field holding a half-typed date, if any. The browser reports its value as empty. */
  const findIncompleteDate = () => DATE_FIELDS.find(({ key }) => dateInputs.current[key]?.validity.badInput);

  const isDirty =
    rating !== saved.rating ||
    notes !== saved.notes ||
    status !== saved.status ||
    platformId !== saved.platformId ||
    dates.startedOn !== saved.startedOn ||
    dates.finishedOn !== saved.finishedOn;

  // Reloading or closing the tab would lose the changes too, so the browser asks first.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (isDirty || findIncompleteDate()) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  useEffect(() => {
    if (confirmingDiscard) keepEditingRef.current?.focus();
  }, [confirmingDiscard]);

  /** Every way out (Escape, backdrop, close button, Cancel) comes here: unsaved changes are never dropped silently. */
  const requestClose = () => {
    if (isSubmitting) return;
    if (!isDirty && !findIncompleteDate()) {
      onClose();
      return;
    }
    if (confirmingDiscard) {
      // A second Escape or backdrop click while asking means "never mind".
      keepEditing();
      return;
    }
    focusBeforePrompt.current = document.activeElement as HTMLElement | null;
    setConfirmingDiscard(true);
  };

  const keepEditing = () => {
    setConfirmingDiscard(false);
    const target = focusBeforePrompt.current;
    // The prompt replaced the footer buttons, so focus goes back after they render again.
    requestAnimationFrame(() => (target?.isConnected ? target : keepEditingRef.current)?.focus());
  };

  const handleSave = async () => {
    if (isSubmitting) return;
    // Saving a half-typed date would clear it without a word.
    const incomplete = findIncompleteDate();
    if (incomplete) {
      setError(`${incomplete.label} isn't a complete date. Finish it or clear it.`);
      dateInputs.current[incomplete.key]?.focus();
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      await onUpdate(game._id, { rating, notes, status, platformId, ...dates });
    } catch (err) {
      setError(err instanceof VaultedClientError ? err.message : "Your changes weren't saved. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const atLimit = notes.length >= NOTES_MAX_LENGTH;

  return (
    <Modal isOpen={isOpen} onClose={requestClose} className="flex max-h-[90vh] max-w-2xl flex-col sm:max-w-3xl">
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
              <NoCover iconClassName="size-6" />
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
          <ModalCloseButton onClose={requestClose} className="sm:hidden" />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col sm:min-h-0">
          <div className="hidden shrink-0 justify-end px-4 pt-4 sm:flex">
            <ModalCloseButton onClose={requestClose} className="m-0" />
          </div>

          <div className="flex-1 space-y-7 p-5 sm:overflow-y-auto sm:px-8 sm:pb-6 sm:pt-0">
            <div>
              <p id={ratingLabelId} className={fieldLabelClass}>
                Rating
              </p>
              <RatingSelector rating={rating} onChange={setRating} labelledBy={ratingLabelId} />
            </div>

            <fieldset>
              <legend className={fieldLabelClass}>Status</legend>
              <StatusSelector value={status} onChange={changeStatus} />
            </fieldset>

            <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
              {DATE_FIELDS.map(({ key, label }) => (
                <div key={key}>
                  <label htmlFor={`edit-${key}`} className={fieldLabelClass}>
                    {label}
                  </label>
                  <input
                    ref={(input) => {
                      dateInputs.current[key] = input;
                    }}
                    id={`edit-${key}`}
                    type="date"
                    // Keeps the year to four digits.
                    max="9999-12-31"
                    value={dates[key] ?? ""}
                    onChange={(e) => {
                      const value = e.target.value || null;
                      setEditedDates((edited) => ({ ...edited, [key]: value }));
                    }}
                    className={fieldInputClass}
                  />
                </div>
              ))}
            </div>

            {game.availablePlatforms.length > 0 ? (
              <div>
                <label htmlFor="edit-platform" className={fieldLabelClass}>
                  Platform
                </label>
                <div className="relative">
                  <select
                    id="edit-platform"
                    value={platformId ?? ""}
                    onChange={(e) => setPlatformId(e.target.value ? Number(e.target.value) : null)}
                    className={cn(fieldInputClass, "cursor-pointer appearance-none pr-10 [color-scheme:dark]")}
                  >
                    <option value="">Not set</option>
                    {game.availablePlatforms.map(({ id, name }) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-subtle"
                    aria-hidden
                  />
                </div>
              </div>
            ) : (
              <div>
                <p className={fieldLabelClass}>Platform</p>
                <p className="text-sm text-muted">No available platforms are known for this game.</p>
              </div>
            )}

            {game.genres.length > 0 && (
              <div>
                <p className={fieldLabelClass}>Genres</p>
                <p className="text-sm text-ink">{game.genres.map(({ name }) => name).join(", ")}</p>
              </div>
            )}

            <div>
              <div className="mb-3 flex items-center justify-between">
                <label htmlFor="edit-notes" className={cn(fieldLabelClass, "mb-0")}>
                  Notes
                </label>
                <span
                  id="edit-notes-count"
                  className={cn("text-xs font-bold tabular-nums", atLimit ? "text-warn" : "text-subtle")}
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

          {confirmingDiscard ? (
            <div
              role="group"
              aria-labelledby={discardPromptId}
              className="flex shrink-0 flex-col gap-3 border-t border-white/5 px-5 py-4 sm:flex-row sm:items-center sm:px-8"
            >
              <p id={discardPromptId} className="flex-1 text-sm font-bold text-ink">
                Discard changes?
                <span className="block text-xs font-normal text-muted">Your edits to this game won't be saved.</span>
              </p>
              <div className="flex gap-3">
                <button
                  ref={keepEditingRef}
                  type="button"
                  onClick={keepEditing}
                  className={cn(primaryButtonClass, "flex-1 rounded-lg sm:flex-none")}
                >
                  Keep editing
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className={cn(
                    secondaryButtonClass,
                    "flex-1 rounded-lg text-danger hover:border-danger/40 hover:text-danger sm:flex-none"
                  )}
                >
                  Discard
                </button>
              </div>
            </div>
          ) : (
            <div className="flex shrink-0 gap-3 border-t border-white/5 px-5 py-4 sm:px-8">
              <button
                type="button"
                onClick={requestClose}
                disabled={isSubmitting}
                className={cn(secondaryButtonClass, "flex-1 rounded-lg")}
              >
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
          )}
        </div>
      </div>
    </Modal>
  );
}
