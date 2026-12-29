import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { MAX_CATALOG_LOOKUP, NOTES_MAX_LENGTH, RATING_MAX, type GameStatus, type IGDBGame } from "../types";
import { vaulted, VaultedClientError } from "../lib/vaultedClient";
import { CSV_HEADERS } from "../lib/collectionExport";
import {
  gamesToImport,
  ImportFileError,
  isSettled,
  matchRows,
  MAX_IMPORT_BYTES,
  MAX_IMPORT_ROWS,
  MAX_TITLE_MATCHES,
  readImportFile,
  reviewRows,
  type ImportField,
  type ImportRow,
  type ReviewedRow,
  type RowState,
} from "../lib/collectionImport";
import { formatReleaseYear, NOT_RATED_LABEL } from "../lib/format";
import { isCalendarDay, isTimestamp, localToday } from "../lib/gameDates";
import { STATUS_OPTIONS } from "../lib/gameStatus";
import { cn } from "../lib/utils";
import { StatusSelector } from "./StatusSelector";
import {
  destructiveButtonClass,
  fieldInputClass,
  fieldLabelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "./controlStyles";
import { FormError, Modal, ModalHeader } from "./Modal";
import { NavSelect } from "./NavSelect";

interface ImportModalProps {
  onClose: () => void;
  /** Called when an import has ended and the Collection may have new Games. */
  onImported: () => void;
}

/** Few enough rows on screen that a 5,000-row file stays quick. */
const ROWS_PER_PAGE = 50;

const STATE_LABELS: Record<RowState, string> = {
  matched: "Matched",
  choice: "Needs a choice",
  owned: "Already in your Collection",
  repeat: "Repeated in the file",
  not_found: "Not found",
  unchecked: "Not checked yet",
  skipped: "Skipped",
};
const ROW_STATES = Object.keys(STATE_LABELS) as RowState[];

type RowFilter = "all" | "problems" | RowState;

interface Outcome {
  added: number;
  skipped: number;
  failures: { title: string; error: string }[];
}

const messageOf = (error: unknown, fallback: string) =>
  error instanceof VaultedClientError || error instanceof ImportFileError ? error.message : fallback;

const plural = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString("en")} ${count === 1 ? one : many}`;

/** Picks a CSV file, matches its rows to the Catalog, has the player review them, and only then saves. */
export function ImportModal({ onClose, onImported }: ImportModalProps) {
  const [step, setStep] = useState<"pick" | "matching" | "review" | "saving" | "done">("pick");
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [ownedIds, setOwnedIds] = useState<ReadonlySet<number>>(() => new Set());
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [defaultStatus, setDefaultStatus] = useState<GameStatus>("backlog");
  const [filter, setFilter] = useState<RowFilter>("all");
  /** Indexes of the rows the filter chose. Fixed until it is changed, so a row being fixed doesn't vanish. */
  const [shown, setShown] = useState<number[]>([]);
  const [page, setPage] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  /** Whether the rows being matched were already reviewed, so there is a review to go back to. */
  const [retrying, setRetrying] = useState(false);
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  const matching = useRef<AbortController | null>(null);
  const stepRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const focusBeforePrompt = useRef<HTMLElement | null>(null);
  const fileId = useId();

  const review = useMemo(() => reviewRows(rows, ownedIds), [rows, ownedIds]);
  const toImport = useMemo(() => gamesToImport(review, defaultStatus), [review, defaultStatus]);
  const counts = useMemo(() => {
    const byFilter = { all: review.length, problems: 0 } as Record<RowFilter, number>;
    for (const state of ROW_STATES) byFilter[state] = 0;
    for (const { state, problems } of review) {
      byFilter[state]++;
      if (Object.keys(problems).length > 0) byFilter.problems++;
    }
    return byFilter;
  }, [review]);

  const wouldLoseWork = step === "matching" || step === "review" || step === "saving";

  useEffect(() => () => matching.current?.abort(), []);

  // What had focus went away with the step before. Without this, Escape and Tab would leave the dialog.
  useEffect(() => {
    if (step !== "pick" && !confirmingLeave) stepRef.current?.focus();
    // Only a new step moves focus, not the prompt closing.
  }, [step]);

  useEffect(() => {
    if (confirmingLeave) keepRef.current?.focus();
  }, [confirmingLeave]);

  useEffect(() => {
    if (!wouldLoseWork) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [wouldLoseWork]);

  const keepGoing = () => {
    setConfirmingLeave(false);
    const target = focusBeforePrompt.current;
    // The prompt replaced the footer, so focus goes back after that renders again.
    requestAnimationFrame(() => (target?.isConnected ? target : stepRef.current)?.focus());
  };

  /** Escape, the backdrop, the close button and Cancel all come here: a review is never dropped silently. */
  const requestClose = () => {
    if (step === "saving") return;
    if (!wouldLoseWork) onClose();
    else if (confirmingLeave) keepGoing();
    else {
      focusBeforePrompt.current = document.activeElement as HTMLElement | null;
      setConfirmingLeave(true);
    }
  };

  const match = async (toMatch: ImportRow[], { retry = false } = {}) => {
    const controller = new AbortController();
    matching.current = controller;
    setError(null);
    setRows(toMatch);
    setRetrying(retry);
    setProgress({ done: toMatch.filter(isSettled).length, total: toMatch.length });
    setStep("matching");
    const result = await matchRows(
      toMatch,
      { lookup: vaulted.catalog.lookup, search: vaulted.catalog.search, statusesOf: vaulted.games.statusesOf },
      { signal: controller.signal, onProgress: (done) => setProgress({ done, total: toMatch.length }) }
    );
    if (controller.signal.aborted) return;
    setRows(result.rows);
    setOwnedIds(result.ownedIds);
    if (result.error) setError(messageOf(result.error, "The Catalog isn't answering right now."));
    setFilter("all");
    setShown(result.rows.map((_, index) => index));
    setPage(0);
    setStep("review");
  };

  const pickFile = async (file: File) => {
    setError(null);
    try {
      await match(await readImportFile(file));
    } catch (err) {
      setError(messageOf(err, "This file couldn't be read. Try again."));
    }
  };

  const cancelMatching = () => {
    matching.current?.abort();
    setConfirmingLeave(false);
    setStep(retrying ? "review" : "pick");
  };

  const applyFilter = (next: RowFilter) => {
    setFilter(next);
    setPage(0);
    setShown(
      review.flatMap(({ state, problems }, index) =>
        next === "all" || next === state || (next === "problems" && Object.keys(problems).length > 0) ? [index] : []
      )
    );
  };

  const goToPage = (next: number) => {
    setPage(next);
    listRef.current?.focus();
    listRef.current?.scrollIntoView({ block: "start" });
  };

  const changeRow = (number: number, changes: Partial<ImportRow>) =>
    setRows((current) => current.map((row) => (row.number === number ? { ...row, ...changes } : row)));

  const save = async () => {
    if (toImport.length === 0) return;
    const titles = new Map(review.map(({ row }) => [row.match?.igdbId, row.match?.title]));
    const fail = (igdbId: number | null, reason: string) =>
      failures.push({ title: titles.get(igdbId ?? undefined) ?? "A Game", error: reason });
    const failures: Outcome["failures"] = [];
    let added = 0;

    setProgress({ done: 0, total: toImport.length });
    setStep("saving");
    for (let start = 0; start < toImport.length; start += MAX_CATALOG_LOOKUP) {
      try {
        for (const result of await vaulted.games.import(toImport.slice(start, start + MAX_CATALOG_LOOKUP))) {
          if (result.outcome === "added") added++;
          if (result.outcome === "failed") fail(result.igdbId, result.error ?? "It wasn't imported.");
        }
        setProgress({ done: Math.min(start + MAX_CATALOG_LOOKUP, toImport.length), total: toImport.length });
      } catch (err) {
        // Whatever stopped this batch would stop the rest too.
        const reason = messageOf(err, "It wasn't imported.");
        for (const { igdbId } of toImport.slice(start)) fail(igdbId, reason);
        break;
      }
    }
    setOutcome({ added, skipped: rows.length - added - failures.length, failures });
    setStep("done");
    onImported();
  };

  const pages = Math.max(1, Math.ceil(shown.length / ROWS_PER_PAGE));
  const unresolved = counts.choice + counts.not_found + counts.unchecked;

  const progressBar = (label: string, note: string) => (
    <div className="space-y-4 py-10 text-center">
      <p className="text-sm font-semibold text-ink">{label}</p>
      <progress aria-label={label} value={progress.done} max={progress.total} className="h-2 w-full max-w-sm accent-accent" />
      <p className="text-xs text-muted">
        {progress.done.toLocaleString("en")} of {progress.total.toLocaleString("en")}
      </p>
      <p className="text-xs text-muted">{note}</p>
    </div>
  );

  const footer: Record<typeof step, ReactNode> = {
    pick: (
      <button type="button" onClick={onClose} className={secondaryButtonClass}>
        Cancel
      </button>
    ),
    matching: (
      <button type="button" onClick={cancelMatching} className={secondaryButtonClass}>
        Cancel matching
      </button>
    ),
    review: (
      <>
        <button type="button" onClick={requestClose} className={secondaryButtonClass}>
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void save()}
          disabled={toImport.length === 0}
          className={primaryButtonClass}
        >
          Import {plural(toImport.length, "Game")}
        </button>
      </>
    ),
    saving: null,
    done: (
      <button type="button" onClick={onClose} className={primaryButtonClass}>
        Done
      </button>
    ),
  };

  return (
    <Modal isOpen onClose={requestClose} className="flex max-h-[90vh] max-w-3xl flex-col">
      <ModalHeader onClose={requestClose} className="mb-0 shrink-0 border-b border-line px-5 py-4 sm:px-8">
        Import Games
      </ModalHeader>

      <div ref={stepRef} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto p-5 outline-none sm:px-8">
        {step === "pick" && (
          <div className="space-y-5">
            <p className="text-sm text-muted">
              Pick a CSV file exported from here, or any CSV with a Title column. You check every row before anything is
              saved. Up to {MAX_IMPORT_BYTES / 1024 / 1024} MB and {MAX_IMPORT_ROWS.toLocaleString("en")} rows,{" "}
              {MAX_TITLE_MATCHES} of them without a Catalog id.
            </p>
            <div>
              <label htmlFor={fileId} className={fieldLabelClass}>
                CSV file
              </label>
              <input
                id={fileId}
                data-autofocus
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  // Cleared so that picking the same file again, once corrected, still counts as a change.
                  e.target.value = "";
                  if (file) void pickFile(file);
                }}
                className={cn(
                  fieldInputClass,
                  "cursor-pointer file:mr-4 file:min-h-11 file:cursor-pointer file:rounded-lg file:border-0 file:bg-accent file:px-4 file:text-sm file:font-semibold file:text-accent-ink"
                )}
              />
            </div>
            {error && <FormError>{error}</FormError>}
          </div>
        )}

        {step === "matching" && progressBar("Matching rows to the Catalog", "Up to four titles are searched for each second.")}
        {step === "saving" && progressBar("Importing your Games", "Keep this open until it is done.")}

        {step === "review" && (
          <div className="space-y-5">
            {(error || counts.unchecked > 0) && (
              <div className="flex flex-col gap-3 rounded-lg border border-danger/30 bg-danger/10 p-4 sm:flex-row sm:items-center">
                <div className="flex-1">
                  <FormError>
                    {counts.unchecked > 0 && `${plural(counts.unchecked, "row")} not checked yet. `}
                    {error}
                  </FormError>
                </div>
                <button type="button" onClick={() => void match(rows, { retry: true })} className={secondaryButtonClass}>
                  Try again
                </button>
              </div>
            )}

            <p className="text-sm text-muted">
              Nothing is saved yet. {plural(toImport.length, "Game")} will be added
              {unresolved > 0 && `, and ${plural(unresolved, "row")} without a match will be skipped`}.
            </p>

            <div>
              <p className={fieldLabelClass}>Status for rows without one</p>
              <StatusSelector label="Status for rows without one" value={defaultStatus} onChange={setDefaultStatus} />
            </div>

            <div>
              <label htmlFor={`${fileId}-show`} className={fieldLabelClass}>
                Show
              </label>
              <NavSelect
                id={`${fileId}-show`}
                value={filter}
                onChange={(value) => applyFilter(value as RowFilter)}
                options={[
                  { value: "all", label: `All rows (${counts.all})` },
                  { value: "problems", label: `Invalid values (${counts.problems})` },
                  ...ROW_STATES.map((state) => ({ value: state, label: `${STATE_LABELS[state]} (${counts[state]})` })),
                ]}
              />
            </div>

            <ul ref={listRef} tabIndex={-1} aria-label="Rows in the file" className="space-y-3 outline-none">
              {shown.slice(page * ROWS_PER_PAGE, (page + 1) * ROWS_PER_PAGE).map((index) => (
                <ReviewRow
                  key={review[index].row.number}
                  reviewed={review[index]}
                  onChange={(changes) => changeRow(review[index].row.number, changes)}
                  onFoundOwned={(ids) => setOwnedIds((current) => new Set([...current, ...ids]))}
                />
              ))}
            </ul>
            {shown.length === 0 && <p className="py-6 text-center text-sm text-muted">No rows like this.</p>}

            {pages > 1 && (
              <nav aria-label="Pages of rows" className="flex items-center justify-between gap-3">
                <button type="button" disabled={page === 0} onClick={() => goToPage(page - 1)} className={secondaryButtonClass}>
                  Previous
                </button>
                <p className="text-xs text-muted">
                  Page {page + 1} of {pages}
                </p>
                <button
                  type="button"
                  disabled={page === pages - 1}
                  onClick={() => goToPage(page + 1)}
                  className={secondaryButtonClass}
                >
                  Next
                </button>
              </nav>
            )}
          </div>
        )}

        {step === "done" && outcome && (
          <div className="space-y-5">
            <dl className="grid grid-cols-3 gap-3 text-center">
              {(
                [
                  ["Added", outcome.added],
                  ["Skipped", outcome.skipped],
                  ["Failed", outcome.failures.length],
                ] as const
              ).map(([label, count]) => (
                <div key={label} className="flex flex-col-reverse rounded-lg border border-line bg-surface p-4">
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="text-xl font-semibold text-ink">{count.toLocaleString("en")}</dd>
                </div>
              ))}
            </dl>
            {outcome.failures.length > 0 && (
              <>
                <p className="text-sm text-muted">Import the file again to add what is missing. Games already added are skipped.</p>
                <ul aria-label="Failed" className="space-y-2 text-sm">
                  {outcome.failures.slice(0, ROWS_PER_PAGE).map(({ title, error: reason }, index) => (
                    <li key={index} className="break-words text-muted">
                      <span className="font-semibold text-ink">{title}</span>: {reason}
                    </li>
                  ))}
                </ul>
                {outcome.failures.length > ROWS_PER_PAGE && (
                  <p className="text-xs text-muted">And {plural(outcome.failures.length - ROWS_PER_PAGE, "more", "more")}.</p>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {confirmingLeave ? (
        <div
          role="group"
          aria-labelledby={`${fileId}-leave`}
          className="flex shrink-0 flex-col gap-3 border-t border-line px-5 py-4 sm:flex-row sm:items-center sm:px-8"
        >
          <p id={`${fileId}-leave`} className="flex-1 text-sm font-semibold text-ink">
            Leave this import?
            <span className="block text-xs font-normal text-muted">Nothing has been saved, and your choices will be lost.</span>
          </p>
          <div className="flex gap-3">
            <button
              ref={keepRef}
              type="button"
              onClick={keepGoing}
              className={cn(primaryButtonClass, "flex-1 sm:flex-none")}
            >
              Keep going
            </button>
            <button
              type="button"
              onClick={onClose}
              className={cn(destructiveButtonClass, "flex-1 sm:flex-none")}
            >
              Leave
            </button>
          </div>
        </div>
      ) : (
        footer[step] && (
          <div className="flex shrink-0 justify-end gap-3 border-t border-line px-5 py-4 sm:px-8">{footer[step]}</div>
        )
      )}
    </Modal>
  );
}

const STATE_COLORS: Partial<Record<RowState, string>> = {
  choice: "text-ink",
  unchecked: "text-danger",
};

function ReviewRow({
  reviewed: { row, state, repeatOf, problems },
  onChange,
  onFoundOwned,
}: {
  reviewed: ReviewedRow;
  onChange: (changes: Partial<ImportRow>) => void;
  /** Reports which titles a search here found to be in the Collection. */
  onFoundOwned: (igdbIds: number[]) => void;
}) {
  const [choosing, setChoosing] = useState(false);
  const chooseRef = useRef<HTMLButtonElement>(null);
  const fileTitle = row.cells.title?.trim() || "No title";
  const name = `row ${row.number}, ${fileTitle}`;
  // A field stays editable once fixed, so the player can change their mind.
  const fields = [...new Set([...Object.keys(problems), ...Object.keys(row.edits)])] as ImportField[];

  return (
    <li className="rounded-lg border border-line p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="break-words text-sm font-semibold text-ink">
            <span className="font-normal text-muted">Row {row.number} · </span>
            {fileTitle}
          </h3>
          <p className={cn("text-xs font-semibold", STATE_COLORS[state] ?? "text-muted")}>
            {STATE_LABELS[state]}
            {state === "repeat" && ` (same as row ${repeatOf})`}
          </p>
          {row.match && (
            <p className="break-words text-xs text-muted">
              {row.match.title} · {formatReleaseYear(row.match.releaseYear)}
            </p>
          )}
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            ref={chooseRef}
            type="button"
            aria-expanded={choosing}
            aria-label={`${row.match ? "Change" : "Choose"} match for ${name}`}
            onClick={() => setChoosing(!choosing)}
            className={secondaryButtonClass}
          >
            {row.match ? "Change" : "Choose"}
          </button>
          <button
            type="button"
            aria-label={`${row.skipped ? "Include" : "Skip"} ${name}`}
            onClick={() => onChange({ skipped: !row.skipped })}
            className={secondaryButtonClass}
          >
            {row.skipped ? "Include" : "Skip"}
          </button>
        </div>
      </div>

      {choosing && (
        <MatchPicker
          row={row}
          onFoundOwned={onFoundOwned}
          onPick={(match) => {
            onChange({ match, checked: true, skipped: false });
            setChoosing(false);
            chooseRef.current?.focus();
          }}
        />
      )}

      {fields.length > 0 && (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          {fields.map((field) => (
            <div key={field} className="space-y-2">
              {problems[field] && (
                <p className="break-words text-xs text-danger">
                  {problems[field]}
                  {field !== "catalogId" && " Left out unless you fix it."}
                </p>
              )}
              <FieldEditor
                field={field}
                row={row}
                label={`${CSV_HEADERS[field]} for ${name}`}
                onEdit={(text) => onChange({ edits: { ...row.edits, [field]: text } })}
              />
            </div>
          ))}
        </div>
      )}
    </li>
  );
}

/** Corrects one invalid value. It starts from what the file says where the field can show it. */
function FieldEditor({
  field,
  row,
  label,
  onEdit,
}: {
  field: ImportField;
  row: ImportRow;
  label: string;
  onEdit: (text: string) => void;
}) {
  const edited = row.edits[field] ?? "";

  if (field === "notes") {
    const text = row.edits.notes ?? row.cells.notes ?? "";
    return (
      <>
        <textarea
          aria-label={label}
          rows={4}
          value={text}
          onChange={(e) => onEdit(e.target.value)}
          className={fieldInputClass}
        />
        <p className={cn("text-xs", text.length > NOTES_MAX_LENGTH ? "text-warn" : "text-muted")}>
          {text.length}/{NOTES_MAX_LENGTH}
        </p>
      </>
    );
  }
  if (field === "startedOn" || field === "finishedOn") {
    return (
      <input
        type="date"
        max="9999-12-31"
        aria-label={label}
        value={row.edits[field] ?? (isCalendarDay(row.cells[field]) ? row.cells[field] : "")}
        onChange={(e) => onEdit(e.target.value)}
        className={fieldInputClass}
      />
    );
  }
  if (field === "addedAt") {
    return (
      <input
        type="date"
        max="9999-12-31"
        aria-label={label}
        value={isTimestamp(edited) ? localToday(new Date(edited)) : ""}
        // Midday where the player is, so it reads as that day.
        onChange={(e) => onEdit(e.target.value && new Date(`${e.target.value}T12:00`).toISOString())}
        className={fieldInputClass}
      />
    );
  }

  const options: Partial<Record<ImportField, { empty: string; choices: { value: string; label: string }[] }>> = {
    status: { empty: "Status for rows without one", choices: STATUS_OPTIONS },
    rating: {
      empty: NOT_RATED_LABEL,
      choices: Array.from({ length: RATING_MAX + 1 }, (_, n) => ({ value: String(n), label: String(n) })),
    },
    platform: { empty: "Not set", choices: (row.match?.platforms ?? []).map(({ name }) => ({ value: name, label: name })) },
  };
  const select = options[field];
  if (!select) return null;
  return (
    <NavSelect
      ariaLabel={label}
      value={edited}
      onChange={onEdit}
      options={[{ value: "", label: select.empty }, ...select.choices]}
    />
  );
}

/** The titles the Catalog found for a row, and a search for others. */
function MatchPicker({
  row,
  onPick,
  onFoundOwned,
}: {
  row: ImportRow;
  onPick: (match: IGDBGame) => void;
  onFoundOwned: (igdbIds: number[]) => void;
}) {
  const [query, setQuery] = useState(row.cells.title?.trim() ?? "");
  const [results, setResults] = useState(row.candidates);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(row.checked);
  const [error, setError] = useState<string | null>(null);

  const search = async (e: FormEvent) => {
    e.preventDefault();
    if (searching || !query.trim()) return;
    setSearching(true);
    setError(null);
    try {
      const found = await vaulted.catalog.search(query);
      const owned = await vaulted.games.statusesOf(found.map(({ igdbId }) => igdbId));
      onFoundOwned(owned.map(({ igdbId }) => igdbId));
      setResults(found);
      setSearched(true);
    } catch (err) {
      setError(messageOf(err, "Search isn't working right now. Try again."));
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="mt-4 space-y-3 border-t border-line pt-4">
      <form onSubmit={(e) => void search(e)} className="flex gap-2">
        <input
          type="search"
          aria-label={`Search the Catalog for row ${row.number}`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={cn(fieldInputClass, "min-w-0")}
        />
        <button type="submit" aria-disabled={searching} className={secondaryButtonClass}>
          {searching ? "Searching…" : "Search"}
        </button>
      </form>
      {error && <FormError>{error}</FormError>}
      <p role="status" className="text-xs text-muted">
        {!searching && searched && (results.length > 0 ? plural(results.length, "title") : "No titles found. Try another search.")}
      </p>
      <ul className="space-y-1">
        {results.map((result) => (
          <li key={result.igdbId}>
            <button
              type="button"
              aria-pressed={row.match?.igdbId === result.igdbId}
              onClick={() => onPick(result)}
              className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-sm text-ink transition-colors hover:bg-line aria-pressed:bg-accent aria-pressed:text-accent-ink aria-pressed:*:text-accent-ink"
            >
              <span className="min-w-0 break-words">{result.title}</span>
              <span className="shrink-0 text-xs text-muted">{formatReleaseYear(result.releaseYear)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
