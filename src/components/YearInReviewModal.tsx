import { useEffect, useState } from "react";
import { formatRating } from "../lib/format";
import { VaultedClientError } from "../lib/vaultedClient";
import type { YearInReview } from "../types";
import { FormError, Modal, ModalBody, ModalEmpty, ModalHeader, ModalLoading } from "./Modal";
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
    <Modal isOpen={isOpen} onClose={onClose} className="max-w-lg">
      <ModalHeader onClose={onClose}>Year in review</ModalHeader>
      {/* Focusable, so arrow keys can scroll it: the only control in it is a select, which takes them. */}
      <ModalBody tabIndex={0} role="group" aria-label="Your year" className="focus-visible:-outline-offset-2">
        {error ? (
          <FormError>{error}</FormError>
        ) : !review ? (
          <ModalLoading>Loading your years</ModalLoading>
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
                  <h3 className="mb-3 text-xs font-medium text-muted">Finished by month</h3>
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
                    <h3 className="mb-3 text-xs font-medium text-muted">Top Rated</h3>
                    <ol className="divide-y divide-line rounded-lg ring-1 ring-inset ring-line">
                      {summary.topRated.map(({ title, rating }, i) => (
                        <li key={i} className="flex items-baseline justify-between gap-4 px-4 py-3">
                          <span className="truncate text-sm font-semibold text-ink" title={title}>
                            {title}
                          </span>
                          <span className="shrink-0 text-xs text-muted">{formatRating(rating)}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </>
            ) : (
              <ModalEmpty
                title="No finished Games to show yet"
                hint="Change a Game to Complete when you finish it, or add a Finished date to a Complete Game in Edit Game."
              />
            )}
            {undated > 0 && (
              <p className="text-xs text-muted">
                {undated === 1
                  ? "1 Complete Game has no Finished date, so it isn't counted."
                  : `${undated} Complete Games have no Finished date, so they aren't counted.`}
              </p>
            )}
          </div>
        )}
      </ModalBody>
    </Modal>
  );
}
