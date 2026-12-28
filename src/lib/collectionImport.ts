import {
  MAX_CATALOG_LOOKUP,
  NOTES_MAX_LENGTH,
  RATING_MAX,
  RATING_MIN,
  type CollectionStatus,
  type GameStatus,
  type IGDBGame,
  type ImportedGame,
} from "../types";
import { CSV_HEADERS } from "./collectionExport";
import { isCalendarDay, isTimestamp } from "./gameDates";
import { isValidGameStatus } from "./gameStatus";

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 5000;
export const MAX_TITLE_MATCHES = 500;
/** No title is this long, and a cell that is would be refused as a search. */
const TITLE_SEARCH_MAX_LENGTH = 200;
/** IGDB answers four a second, so asking for more at once would only make them queue. */
const SEARCHES_AT_ONCE = 4;

const NOT_CSV = "This isn't a CSV file Vaulted can read. Save it as CSV UTF-8, with commas between columns, and try again.";

/** A file that can't be imported at all, with a message ready to show the user. */
export class ImportFileError extends Error {}

const IMPORT_FIELDS = [
  "catalogId",
  "title",
  "status",
  "rating",
  "platform",
  "startedOn",
  "finishedOn",
  "notes",
  "addedAt",
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];
/** The text of a row's cells. A column the file doesn't have is left out. */
export type ImportCells = Partial<Record<ImportField, string>>;

export interface ImportRow {
  /** Where it is in the file as a spreadsheet numbers it: the header is row 1. */
  number: number;
  cells: ImportCells;
  /** What the player typed over an invalid cell. */
  edits: ImportCells;
  /** Whether the Catalog has been asked about this row. */
  checked: boolean;
  /** What the Catalog found for it. */
  candidates: IGDBGame[];
  match: IGDBGame | null;
  skipped: boolean;
}

/** Splits CSV text into rows of cells. Throws when a quote is never closed. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let at = 0;
  while (at < text.length) {
    let cell = "";
    if (text[at] === '"') {
      for (;;) {
        const close = text.indexOf('"', at + 1);
        if (close === -1) throw new ImportFileError(NOT_CSV);
        cell += text.slice(at + 1, close);
        at = close + 1;
        if (text[at] !== '"') break;
        cell += '"';
      }
    }
    const start = at;
    while (at < text.length && text[at] !== "," && text[at] !== "\r" && text[at] !== "\n") at++;
    row.push(cell + text.slice(start, at));
    if (text[at] === ",") {
      at++;
      // A comma at the very end still has an empty cell after it.
      if (at < text.length) continue;
      row.push("");
    } else if (text[at] === "\r" && text[at + 1] === "\n") at += 2;
    else at++;
    rows.push(row);
    row = [];
  }
  return rows;
}

function catalogIdOf({ catalogId = "" }: ImportCells): number | null {
  return /^[1-9]\d{0,8}$/.test(catalogId.trim()) ? Number(catalogId) : null;
}

const titleKey = ({ title = "" }: { title?: string }) => title.trim().toLowerCase();

/** Reads the rows of a CSV file's text, refusing one that has no titles or is over a limit. */
export function readImport(text: string): ImportRow[] {
  if (text.includes("\0")) throw new ImportFileError(NOT_CSV);
  const [header, ...lines] = parseCsv(text.replace(/^\uFEFF/, ""));
  if (!header) throw new ImportFileError("This file is empty.");

  const names = header.map((name) => name.trim().toLowerCase());
  const columnOf = (field: keyof typeof CSV_HEADERS) => names.indexOf(CSV_HEADERS[field].toLowerCase());
  if (columnOf("title") === -1) {
    throw new ImportFileError("This file has no Title column. Its first row must name the columns, separated by commas.");
  }
  // Only an export marks formula-like text with a ', so in any other file that ' is the player's own.
  const isExport = (Object.keys(CSV_HEADERS) as (keyof typeof CSV_HEADERS)[]).every((field) => columnOf(field) !== -1);

  const rows = lines.flatMap((line, index): ImportRow[] => {
    if (line.every((cell) => !cell.trim())) return [];
    const cells: ImportCells = {};
    for (const field of IMPORT_FIELDS) {
      const column = columnOf(field);
      if (column === -1) continue;
      const cell = line[column] ?? "";
      cells[field] = isExport ? cell.replace(/^'(?=[=+\-@\t\r'])/, "") : cell;
    }
    return [{ number: index + 2, cells, edits: {}, checked: false, candidates: [], match: null, skipped: false }];
  });

  if (rows.length === 0) throw new ImportFileError("This file has no Games in it.");
  if (rows.length > MAX_IMPORT_ROWS) {
    throw new ImportFileError(
      `This file has ${rows.length.toLocaleString("en")} rows. The limit is ${MAX_IMPORT_ROWS.toLocaleString("en")}.`
    );
  }
  const byTitle = rows.filter(({ cells }) => catalogIdOf(cells) === null).length;
  if (byTitle > MAX_TITLE_MATCHES) {
    throw new ImportFileError(
      `This file has ${byTitle.toLocaleString("en")} rows without a Catalog id. The limit is ${MAX_TITLE_MATCHES}, since each is searched for by title.`
    );
  }
  return rows;
}

/** Reads the file the player picked. */
export async function readImportFile(file: File): Promise<ImportRow[]> {
  if (!/\.csv$/i.test(file.name)) throw new ImportFileError(NOT_CSV);
  if (file.size > MAX_IMPORT_BYTES) throw new ImportFileError("This file is over the 5 MB limit.");
  const bytes = await file.arrayBuffer();
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new ImportFileError(NOT_CSV);
  }
  return readImport(text);
}

/** Whether there is nothing to ask the Catalog about a row. */
export const isSettled = ({ checked, skipped }: ImportRow) => checked || skipped;

interface MatchSources {
  lookup: (igdbIds: readonly number[]) => Promise<IGDBGame[]>;
  search: (title: string) => Promise<IGDBGame[]>;
  statusesOf: (igdbIds: readonly number[]) => Promise<CollectionStatus[]>;
}

/**
 * Asks the Catalog about every row not checked yet or skipped, then which of the titles found are in the Collection.
 * Stops at the first failure, keeping what was found, so calling it again takes up the remaining rows.
 */
export async function matchRows(
  rows: readonly ImportRow[],
  { lookup, search, statusesOf }: MatchSources,
  { signal, onProgress }: { signal: AbortSignal; onProgress: (done: number) => void }
): Promise<{ rows: ImportRow[]; ownedIds: Set<number>; error: unknown }> {
  const next = new Map(rows.map((row) => [row.number, row]));
  let done = rows.filter(isSettled).length;
  let error: unknown = null;
  const stopped = () => signal.aborted || error !== null;

  const settle = (group: ImportRow[], found: (row: ImportRow) => Pick<ImportRow, "candidates" | "match">) => {
    for (const row of group) next.set(row.number, { ...row, checked: true, ...found(row) });
    done += group.length;
    if (!signal.aborted) onProgress(done);
  };

  const byId: ImportRow[] = [];
  const byTitle = new Map<string, ImportRow[]>();
  for (const row of rows) {
    if (isSettled(row)) continue;
    const key = titleKey(row.cells);
    if (catalogIdOf(row.cells) !== null) byId.push(row);
    else if (!key || key.length > TITLE_SEARCH_MAX_LENGTH) settle([row], () => ({ candidates: [], match: null }));
    else byTitle.set(key, [...(byTitle.get(key) ?? []), row]);
  }

  try {
    for (let start = 0; start < byId.length && !stopped(); start += MAX_CATALOG_LOOKUP) {
      const group = byId.slice(start, start + MAX_CATALOG_LOOKUP);
      const titles = await lookup([...new Set(group.map(({ cells }) => catalogIdOf(cells)!))]);
      const titleById = new Map(titles.map((title) => [title.igdbId, title]));
      settle(group, ({ cells }) => {
        const match = titleById.get(catalogIdOf(cells)!) ?? null;
        return { match, candidates: match ? [match] : [] };
      });
    }
  } catch (failure) {
    error = failure;
  }

  const waiting = [...byTitle];
  const searchNext = async () => {
    while (waiting.length > 0 && !stopped()) {
      const [key, group] = waiting.shift()!;
      try {
        const candidates = await search(group[0].cells.title!.trim());
        const exact = candidates.filter((candidate) => titleKey(candidate) === key);
        settle(group, () => ({ candidates, match: exact.length === 1 ? exact[0] : null }));
      } catch (failure) {
        error ??= failure;
      }
    }
  };
  await Promise.all(Array.from({ length: SEARCHES_AT_ONCE }, searchNext));

  const matched = rows.map(({ number }) => next.get(number)!);
  let ownedIds = new Set<number>();
  if (!signal.aborted) {
    try {
      const ids = new Set(
        matched.flatMap(({ candidates, match }) => [...candidates, ...(match ? [match] : [])].map(({ igdbId }) => igdbId))
      );
      ownedIds = new Set((await statusesOf([...ids])).map(({ igdbId }) => igdbId));
    } catch (failure) {
      error ??= failure;
    }
  }
  return { rows: matched, ownedIds, error };
}

/** Where a row stands. Only a matched one is imported. */
export type RowState = "matched" | "choice" | "owned" | "repeat" | "not_found" | "unchecked" | "skipped";

export interface ReviewedRow {
  row: ImportRow;
  state: RowState;
  /** For a repeat, the number of the earlier row with the same title. */
  repeatOf: number | null;
  values: Omit<ImportedGame, "igdbId" | "status"> & { status: GameStatus | null };
  /** What is wrong with each invalid value, which `values` leaves out. */
  problems: Partial<Record<ImportField, string>>;
}

const quoted = (cell: string) => `“${cell.length > 40 ? `${cell.slice(0, 40)}…` : cell}”`;

/** Reads a row's cells, with the player's edits over them, as the values to save. */
function readValues({ cells, edits, match }: ImportRow): Pick<ReviewedRow, "values" | "problems"> {
  const problems: ReviewedRow["problems"] = {};
  /** The cell as `parse` reads it, or null when it is empty or invalid. */
  const read = <T>(field: ImportField, parse: (text: string) => T | null, problem: string): T | null => {
    const text = (edits[field] ?? cells[field] ?? "").trim();
    if (!text) return null;
    const value = parse(text);
    if (value === null) problems[field] = `${CSV_HEADERS[field]} ${quoted(text)} ${problem}`;
    return value;
  };

  read("catalogId", () => catalogIdOf(cells), "isn't a Catalog id, so this row was searched for by title.");
  const status = read(
    "status",
    (text) => (isValidGameStatus(text.toLowerCase()) ? (text.toLowerCase() as GameStatus) : null),
    "isn't Playing, Complete, Backlog or Dropped."
  );
  const rating = read(
    "rating",
    (text) => (/^\d+$/.test(text) && Number(text) >= RATING_MIN && Number(text) <= RATING_MAX ? Number(text) : null),
    `isn't a whole number from ${RATING_MIN} to ${RATING_MAX}.`
  );
  const day = (text: string) => (isCalendarDay(text) ? text : null);
  let startedOn = read("startedOn", day, "isn't a date like 2026-01-31.");
  let finishedOn = read("finishedOn", day, "isn't a date like 2026-01-31.");
  if (startedOn && finishedOn && finishedOn < startedOn) {
    // Either may be the wrong one, so neither is saved until the player says.
    problems.startedOn = `Started “${startedOn}” is after Finished.`;
    problems.finishedOn = `Finished “${finishedOn}” is before Started.`;
    startedOn = finishedOn = null;
  }
  const addedAt = read("addedAt", (text) => (isTimestamp(text) ? text : null), "isn't a date and time like 2026-01-31T12:00:00.000Z.");

  let notes = edits.notes ?? cells.notes ?? "";
  if (notes.length > NOTES_MAX_LENGTH) {
    problems.notes = `Notes are ${notes.length} characters long. The limit is ${NOTES_MAX_LENGTH}.`;
    notes = "";
  }

  // Which Platforms are valid isn't known until there is a match.
  const platformId =
    match &&
    read(
      "platform",
      (text) => match.platforms.find(({ name }) => name.toLowerCase() === text.toLowerCase())?.id ?? null,
      "isn't a platform this title is available on."
    );

  return {
    values: {
      status,
      rating,
      notes,
      startedOn,
      finishedOn,
      // Without a Platform column nothing was said about it, so the Game gets the one it would when added by hand.
      ...(cells.platform === undefined ? {} : { platformId }),
      ...(addedAt ? { addedAt } : {}),
    },
    problems,
  };
}

/** Works out where every row stands. A title counts once: at its first row that isn't skipped. */
export function reviewRows(rows: readonly ImportRow[], ownedIds: ReadonlySet<number>): ReviewedRow[] {
  const firstRow = new Map<string | number, number>();
  return rows.map((row) => {
    const { match, candidates, checked, skipped, number } = row;
    // A row without a match can only be compared by the title in the file.
    const title = titleKey(row.cells);
    const repeatOf = (!skipped && firstRow.get(match?.igdbId ?? title)) || null;
    if (!skipped) {
      for (const key of [match?.igdbId, title]) if (key && !firstRow.has(key)) firstRow.set(key, number);
    }

    const state = skipped
      ? "skipped"
      : match && ownedIds.has(match.igdbId)
        ? "owned"
        : repeatOf
          ? "repeat"
          : match
            ? "matched"
            : !checked
              ? "unchecked"
              : candidates.length > 0
                ? "choice"
                : "not_found";
    return { row, state, repeatOf, ...readValues(row) };
  });
}

/** The Games to save: every matched row, with `defaultStatus` where the file gives no Status. */
export function gamesToImport(review: readonly ReviewedRow[], defaultStatus: GameStatus): ImportedGame[] {
  return review
    .filter(({ state }) => state === "matched")
    .map(({ row, values }) => ({ ...values, igdbId: row.match!.igdbId, status: values.status ?? defaultStatus }));
}
