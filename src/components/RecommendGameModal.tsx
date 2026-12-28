import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { getHighResCoverUrl } from "../lib/coverUrl";
import { formatReleaseYear } from "../lib/format";
import { cn } from "../lib/utils";
import { VaultedClientError } from "../lib/vaultedClient";
import type { Recommendation, Recommendations } from "../types";
import { FormError, Modal, ModalHeader, secondaryButtonClass } from "./Modal";
import { NoCover } from "./NoCover";

interface RecommendGameModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Recommends titles, none of them in `shown`. Rejects with a user-facing message. */
  onRecommend: (shown: Iterable<number>) => Promise<Recommendations>;
  /** Adds a title to the Backlog. Rejects with a user-facing message. */
  onAdd: (title: Recommendation) => Promise<void>;
}

const HINT = "These aren't based on your taste yet. Rate Games in your Collection to improve them.";

/** Stays mounted while closed, so it remembers what it has shown until the page is loaded again. */
export function RecommendGameModal({ isOpen, onClose, onRecommend, onAdd }: RecommendGameModalProps) {
  const [shown, setShown] = useState<(Recommendations & { ranOut: boolean }) | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<number | null>(null);
  const [addedIds, setAddedIds] = useState<ReadonlySet<number>>(() => new Set());
  const [addError, setAddError] = useState<{ igdbId: number; message: string } | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  /** Every title shown since the page was loaded, or since the player started over. */
  const everShown = useRef(new Set<number>());
  // Only the newest request may change the dialog; closing it drops any still out.
  const latest = useRef(0);

  const recommend = async () => {
    const thisRequest = ++latest.current;
    setLoading(true);
    setError(null);
    try {
      const next = await onRecommend(everShown.current);
      if (thisRequest !== latest.current) return;
      // Empty with nothing shown before means there was nothing to run out of.
      setShown({ ...next, ranOut: next.titles.length === 0 && everShown.current.size > 0 });
      for (const { igdbId } of next.titles) everShown.current.add(igdbId);
      // None of these is in the Collection, even one added earlier and removed since.
      setAddedIds(new Set());
      setAddError(null);
      contentRef.current?.scrollTo({ top: 0 });
    } catch (err) {
      if (thisRequest !== latest.current) return;
      setError(err instanceof VaultedClientError ? err.message : "Recommendations couldn't be loaded. Try again.");
    } finally {
      if (thisRequest === latest.current) setLoading(false);
    }
  };

  const recommendRef = useRef(recommend);
  recommendRef.current = recommend;
  useEffect(() => {
    if (!isOpen) return;
    void recommendRef.current();
    return () => {
      latest.current++;
      setShown(null);
      setError(null);
      setAddError(null);
    };
  }, [isOpen]);

  // Trying again removes the button that asked for it; focus must stay in the dialog.
  useEffect(() => {
    if (isOpen && document.activeElement === document.body) {
      contentRef.current?.closest<HTMLElement>('[role="dialog"]')?.focus();
    }
  }, [isOpen, shown, error]);

  const add = async (title: Recommendation) => {
    setAddingId(title.igdbId);
    setAddError(null);
    try {
      await onAdd(title);
      setAddedIds((ids) => new Set(ids).add(title.igdbId));
    } catch (err) {
      setAddError({
        igdbId: title.igdbId,
        message: err instanceof VaultedClientError ? err.message : `${title.title} wasn't added. Try again.`,
      });
    } finally {
      setAddingId(null);
    }
  };

  const titles = shown?.titles ?? [];
  const isEmpty = shown !== null && titles.length === 0;
  const ranOut = shown?.ranOut ?? false;
  // An Add has to finish first, so its result shows on the title it belongs to.
  const busy = loading || addingId !== null;

  const askAgain = () => {
    if (busy) return;
    if (ranOut) everShown.current.clear();
    void recommend();
  };

  const emptyHeading = ranOut ? "That's every recommendation for now" : "Nothing to recommend right now";
  const emptyHint = ranOut
    ? "Start over to see them again, or rate more Games to get new ones."
    : "Rate more Games in your Collection, then try again.";

  let announcement = "";
  if (titles.length > 0) {
    const list = titles.map(({ title, releaseYear, reason }) => `${title}, ${formatReleaseYear(releaseYear)}. ${reason}.`);
    announcement = `Recommended: ${list.join(" ")}${shown?.basedOnTaste ? "" : ` ${HINT}`}`;
  } else if (isEmpty) announcement = `${emptyHeading}. ${emptyHint}`;
  else if (loading) announcement = "Finding titles";

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="max-h-[90vh] max-w-xl">
      <div ref={contentRef} className="max-h-[90vh] overflow-y-auto p-6 sm:p-8">
        <ModalHeader onClose={onClose} className="mb-6">
          Recommend a Game
        </ModalHeader>
        <p role="status" className="sr-only">
          {announcement}
        </p>
        <div className="space-y-6">
          {titles.length > 0 ? (
            <>
              {!shown?.basedOnTaste && <p className="text-[13px] text-muted">{HINT}</p>}
              <ul aria-busy={loading} className={cn("space-y-6 transition-opacity", loading && "opacity-50")}>
                {titles.map((title) => {
                  const added = addedIds.has(title.igdbId);
                  return (
                    <li key={title.igdbId} className="flex gap-4">
                      <div className="aspect-[3/4] w-20 shrink-0 self-start overflow-hidden rounded-md border border-white/5 bg-raised">
                        {title.coverUrl ? (
                          <img
                            src={getHighResCoverUrl(title.coverUrl)!}
                            alt=""
                            width={80}
                            height={107}
                            className="h-full w-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <NoCover />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 py-0.5">
                        <h3 className="break-words text-base font-bold leading-snug tracking-tight text-ink">
                          {title.title}
                        </h3>
                        <p className="mt-1 text-xs tabular-nums text-subtle">
                          {[formatReleaseYear(title.releaseYear), ...title.genres.map(({ name }) => name)].join(" · ")}
                        </p>
                        <p className="mt-2 break-words text-xs text-muted">{title.reason}</p>
                        {/* aria-disabled, not disabled, so it keeps focus once it has done its job. */}
                        <button
                          type="button"
                          aria-disabled={added || busy}
                          aria-label={added ? `Added to Backlog: ${title.title}` : `Add to Backlog: ${title.title}`}
                          onClick={() => !added && !busy && void add(title)}
                          className={cn(
                            secondaryButtonClass,
                            "mt-3 aria-disabled:cursor-not-allowed",
                            !added && "aria-disabled:opacity-50"
                          )}
                        >
                          {addingId === title.igdbId ? "Adding…" : added ? "Added to Backlog" : "Add to Backlog"}
                        </button>
                        {addError?.igdbId === title.igdbId && (
                          <div className="mt-2">
                            <FormError>{addError.message}</FormError>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : isEmpty ? (
            <div className="py-4 text-center">
              <p className="text-sm font-semibold text-ink">{emptyHeading}</p>
              <p className="mt-2 text-[13px] text-muted">{emptyHint}</p>
            </div>
          ) : (
            loading && (
              <div className="flex flex-col items-center justify-center gap-3 py-10 text-subtle" aria-hidden>
                <Loader2 className="size-6 animate-spin" />
                <p className="text-xs">Finding titles</p>
              </div>
            )
          )}

          {error && <FormError>{error}</FormError>}

          {(shown || error) && (
            // One button whatever it says, so focus stays on it.
            <button
              type="button"
              aria-disabled={busy}
              onClick={askAgain}
              className={cn(secondaryButtonClass, "aria-disabled:cursor-not-allowed aria-disabled:opacity-50")}
            >
              {error || (isEmpty && !ranOut) ? "Try again" : ranOut ? "Start over" : "Show others"}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
