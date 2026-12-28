import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { formatRating } from "../lib/format";
import { VaultedClientError } from "../lib/vaultedClient";
import type { YearInReview } from "../types";
import { FormError, Modal, ModalCloseButton, ModalTitle } from "./Modal";
import { NavSelect } from "./NavSelect";
import { CountRow, StatTile } from "./StatsModal";

interface YearInReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Rejects with a user-facing message when it can't be loaded. */
  onLoad: () => Promise<YearInReview>;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function YearInReviewModal({ isOpen, onClose, onLoad }: YearInReviewModalProps) {
  const [review, setReview] = useState<YearInReview | null>(null);
  const [year, setYear] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    // An answer that arrives after closing is dropped, so it can't replace a newer one.
    let current = true;
    onLoad()
      .then((loaded) => {
        if (current) setReview(loaded);
      })
      .catch((err) => {
        if (!current) return;
        setError(err instanceof VaultedClientError ? err.message : "Your Year in review couldn't be loaded. Try again.");
      });
    return () => {
      current = false;
      setReview(null);
      setYear(null);
      setError(null);
    };
  }, [isOpen, onLoad]);

  // Newest first, so the most recent year shows until the player picks one.
  const summary = review?.years.find((candidate) => candidate.year === year) ?? review?.years[0];
  const undated = review?.undatedCount ?? 0;

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="max-h-[90vh] max-w-lg">
      <div className="max-h-[90vh] overflow-y-auto p-6 sm:p-8">
        <div className="mb-6 flex items-center justify-between gap-4">
          <ModalTitle className="text-base font-semibold normal-case tracking-normal text-ink">Year in review</ModalTitle>
          <ModalCloseButton onClose={onClose} />
        </div>
        {error ? (
          <FormError>{error}</FormError>
        ) : !review ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-subtle" role="status">
            <Loader2 className="size-6 animate-spin" aria-hidden />
            <p className="text-xs">Loading your years</p>
          </div>
        ) : (
          <div className="space-y-7">
            {summary ? (
              <>
                <NavSelect
                  ariaLabel="Year"
                  value={summary.year}
                  onChange={setYear}
                  options={review.years.map(({ year }) => ({ value: year, label: year }))}
                />
                <dl className="grid grid-cols-2 gap-3">
                  <StatTile label="Finished">{summary.total}</StatTile>
                  {summary.averageDays !== null && (
                    <StatTile label="Average time to finish">
                      {summary.averageDays} {summary.averageDays === 1 ? "day" : "days"}
                    </StatTile>
                  )}
                </dl>
                <div>
                  <h3 className="mb-3 text-xs font-medium text-subtle">Finished by month</h3>
                  <dl className="space-y-2">
                    {MONTHS.map((month, i) => (
                      <CountRow
                        key={month}
                        label={month}
                        count={summary.byMonth[i]}
                        max={Math.max(...summary.byMonth)}
                      />
                    ))}
                  </dl>
                </div>
                {summary.topRated.length > 0 && (
                  <div>
                    <h3 className="mb-3 text-xs font-medium text-subtle">Highest rated</h3>
                    <ol className="divide-y divide-white/5 rounded-lg ring-1 ring-inset ring-white/5">
                      {summary.topRated.map(({ title, rating }, i) => (
                        <li key={i} className="flex items-baseline justify-between gap-4 px-4 py-3">
                          <span className="truncate text-[13px] font-semibold text-ink" title={title}>
                            {title}
                          </span>
                          <span className="shrink-0 text-xs tabular-nums text-muted">{formatRating(rating)}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </>
            ) : (
              <div className="py-6 text-center">
                <p className="text-sm font-semibold text-ink">No finished Games to show yet</p>
                <p className="mt-2 text-[13px] text-muted">
                  Change a Game to Complete when you finish it, or add a Finished date to a Complete Game in Edit Game.
                </p>
              </div>
            )}
            {undated > 0 && (
              <p className="text-[13px] text-muted">
                {undated === 1
                  ? "1 Complete Game has no Finished date, so it isn't counted."
                  : `${undated} Complete Games have no Finished date, so they aren't counted.`}
              </p>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
