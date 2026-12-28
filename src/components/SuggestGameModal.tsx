import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { getHighResCoverUrl } from "../lib/coverUrl";
import { formatReleaseYear } from "../lib/format";
import { cn } from "../lib/utils";
import { VaultedClientError } from "../lib/vaultedClient";
import type { Game, Suggestion, SuggestionMode } from "../types";
import { FormError, Modal, ModalHeader, primaryButtonClass, secondaryButtonClass } from "./Modal";
import { NoCover } from "./NoCover";

interface SuggestGameModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Suggests a Game, other than the one with the id `after`. Rejects with a user-facing message. */
  onSuggest: (mode: SuggestionMode, after?: string) => Promise<Suggestion>;
  onStart: (game: Game) => void;
  onAddClick: () => void;
}

const MODES: { value: SuggestionMode; label: string }[] = [
  { value: "random", label: "Random" },
  { value: "longest", label: "Waiting longest" },
];

const addedOn = (game: Game) => `Added ${new Date(game.addedAt).toLocaleDateString(undefined, { dateStyle: "long" })}`;

export function SuggestGameModal({ isOpen, onClose, onSuggest, onStart, onAddClick }: SuggestGameModalProps) {
  const [mode, setMode] = useState<SuggestionMode>("random");
  /** The suggestion on screen, and the mode it came from. */
  const [shown, setShown] = useState<(Suggestion & { mode: SuggestionMode }) | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  // Only the newest request may change the dialog; closing it drops any still out.
  const latest = useRef(0);

  const suggest = async (next: SuggestionMode) => {
    const thisRequest = ++latest.current;
    setMode(next);
    setLoading(true);
    setError(null);
    // Switching to Waiting longest starts from the first Game, not from where a random one stands.
    const after = next === "random" || shown?.mode === next ? shown?.game?._id : undefined;
    try {
      const suggestion = await onSuggest(next, after);
      if (thisRequest === latest.current) setShown({ ...suggestion, mode: next });
    } catch (err) {
      if (thisRequest !== latest.current) return;
      setError(err instanceof VaultedClientError ? err.message : "A Game couldn't be suggested. Try again.");
    } finally {
      if (thisRequest === latest.current) setLoading(false);
    }
  };

  const suggestRef = useRef(suggest);
  suggestRef.current = suggest;
  useEffect(() => {
    if (!isOpen) return;
    void suggestRef.current("random");
    return () => {
      latest.current++;
      setShown(null);
      setError(null);
    };
  }, [isOpen]);

  // A new answer can remove the button that asked for it; focus must stay in the dialog.
  useEffect(() => {
    if (isOpen && document.activeElement === document.body) {
      contentRef.current?.closest<HTMLElement>('[role="dialog"]')?.focus();
    }
  }, [isOpen, shown, error]);

  const game = shown?.game;
  const isEmpty = shown !== null && !game;
  const showAskButton = error !== null || shown?.hasAnother;

  let announcement = "";
  if (game) announcement = `Suggested: ${game.title}, ${formatReleaseYear(game.releaseYear)}. ${addedOn(game)}.`;
  else if (isEmpty) announcement = "Your Backlog is empty.";
  else if (loading) announcement = "Finding a Game";

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="max-h-[90vh] max-w-md">
      <div ref={contentRef} className="max-h-[90vh] overflow-y-auto p-6 sm:p-8">
        <ModalHeader onClose={onClose} className="mb-6">
          Suggest a Game
        </ModalHeader>
        <p role="status" className="sr-only">
          {announcement}
        </p>
        <div className="space-y-6">
          {!isEmpty && (
            <div role="group" aria-label="Suggest by" className="flex flex-wrap gap-1.5">
              {MODES.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  onClick={() => mode !== value && void suggest(value)}
                  className={cn(
                    "min-h-11 rounded-full border px-4 text-xs font-black uppercase tracking-widest transition-colors",
                    mode === value
                      ? "border-white bg-white text-black"
                      : "border-white/10 bg-white/5 text-muted hover:border-white/25 hover:text-white"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {game ? (
            <div aria-busy={loading} className={cn("flex gap-4 transition-opacity", loading && "opacity-50")}>
              <div className="aspect-[3/4] w-28 shrink-0 self-start overflow-hidden rounded-md border border-white/5 bg-raised">
                {game.coverUrl ? (
                  <img
                    key={game._id}
                    src={getHighResCoverUrl(game.coverUrl)!}
                    alt=""
                    width={112}
                    height={149}
                    className="h-full w-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <NoCover />
                )}
              </div>
              <div className="min-w-0 py-0.5">
                <h3 className="break-words text-base font-bold leading-snug tracking-tight text-ink">{game.title}</h3>
                <p className="mt-1 text-xs tabular-nums text-subtle">{formatReleaseYear(game.releaseYear)}</p>
                <p className="mt-3 text-xs text-muted">{addedOn(game)}</p>
              </div>
            </div>
          ) : isEmpty ? (
            <div className="py-4 text-center">
              <p className="text-sm font-semibold text-ink">Your Backlog is empty</p>
              <p className="mt-2 text-[13px] text-muted">Add a Game you want to play and mark it Backlog.</p>
              <button type="button" onClick={onAddClick} className={cn(primaryButtonClass, "mt-6")}>
                Add Game
              </button>
            </div>
          ) : (
            loading && (
              <div className="flex flex-col items-center justify-center gap-3 py-10 text-subtle" aria-hidden>
                <Loader2 className="size-6 animate-spin" />
                <p className="text-xs">Finding a Game</p>
              </div>
            )
          )}

          {error && <FormError>{error}</FormError>}

          {(game || showAskButton) && (
            <div className="flex flex-col gap-3 sm:flex-row">
              {game && (
                <button type="button" onClick={() => onStart(game)} className={primaryButtonClass}>
                  Start playing
                </button>
              )}
              {showAskButton && (
                // aria-disabled, not disabled, so it keeps focus while the next Game loads.
                <button
                  type="button"
                  aria-disabled={loading}
                  onClick={() => !loading && void suggest(mode)}
                  className={cn(secondaryButtonClass, "aria-disabled:cursor-not-allowed aria-disabled:opacity-50")}
                >
                  {game && !error ? "Another" : "Try again"}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
