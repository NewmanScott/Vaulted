import type { Game } from "../types";
import { localToday } from "./gameDates";

export type ExportFormat = "csv" | "json";

/** What the file says about a Game, under the names JSON uses. */
function exportedGame(game: Game) {
  return {
    catalogId: game.igdbId,
    title: game.title,
    releaseYear: game.releaseYear,
    status: game.status,
    rating: game.rating,
    platform: game.availablePlatforms.find(({ id }) => id === game.platformId)?.name ?? null,
    startedOn: game.startedOn,
    finishedOn: game.finishedOn,
    notes: game.notes,
    genres: game.genres.map(({ name }) => name),
    availablePlatforms: game.availablePlatforms.map(({ name }) => name),
    addedAt: game.addedAt,
  };
}

export const CSV_HEADERS: Record<keyof ReturnType<typeof exportedGame>, string> = {
  catalogId: "Catalog id",
  title: "Title",
  releaseYear: "Release year",
  status: "Status",
  rating: "Rating",
  platform: "Platform",
  startedOn: "Started",
  finishedOn: "Finished",
  notes: "Notes",
  genres: "Genres",
  availablePlatforms: "Available platforms",
  addedAt: "Date added",
};
const CSV_FIELDS = Object.keys(CSV_HEADERS) as (keyof typeof CSV_HEADERS)[];

function csvCell(value: string | number | string[] | null): string {
  const text = Array.isArray(value) ? value.join("; ") : String(value ?? "");
  // A spreadsheet would run text starting like this as a formula. Marking ' too lets an import undo it exactly.
  const safe = /^[=+\-@\t\r']/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function toCsv(games: Game[]): string {
  const rows = games.map(exportedGame).map((game) => CSV_FIELDS.map((field) => csvCell(game[field])));
  // Without the byte order mark, Excel misreads accents.
  return `\uFEFF${[Object.values(CSV_HEADERS), ...rows].map((row) => `${row.join(",")}\r\n`).join("")}`;
}

export function toJson(games: Game[]): string {
  return JSON.stringify(games.map(exportedGame), null, 2);
}

/** Has the browser save these Games as a file named with today's date. */
export function downloadGames(games: Game[], format: ExportFormat): void {
  const blob =
    format === "csv"
      ? new Blob([toCsv(games)], { type: "text/csv;charset=utf-8" })
      : new Blob([toJson(games)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `vaulted-collection-${localToday()}.${format}`;
  link.click();
  // Some browsers read the file only after asking the player where to save it.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
