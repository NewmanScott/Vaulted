import type { Game, GameDates, GameStatus } from "../types";

/** The calendar day it is where the player is, as YYYY-MM-DD. */
export function localToday(now: Date = new Date()): string {
  const year = String(now.getFullYear()).padStart(4, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Whether the value is a real calendar day written YYYY-MM-DD. Two such days compare as text. */
export function isCalendarDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** Whether the value is a moment written as a UTC ISO timestamp, the way an export writes the date added. */
export function isTimestamp(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString() === value;
}

/** Whole days from one calendar day to a later one; the same day is 0. */
export function daysBetween(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / 86_400_000;
}

/** A title's release date as it is read, such as "May 19, 2015", "May 2015" or "Q2 2015". */
export function formatReleaseDate(releaseDate: string, locale?: string): string {
  const [year, month, day] = releaseDate.split("-");
  if (month.startsWith("Q")) return `${month} ${year}`;
  // The date is read as UTC, so it has to be written as UTC to stay the same day everywhere.
  return new Date(releaseDate).toLocaleDateString(locale, {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
    day: day ? "numeric" : undefined,
  });
}

/** An amount of time, such as "1 day" or "8 months". */
export const formatDuration = (count: number, unit: "day" | "month" | "year") => `${count} ${unit}${count === 1 ? "" : "s"}`;

/** How long ago a Game was added, in whole years, months or days on the player's own calendar. */
export function formatWait(addedAt: string | null, now: Date = new Date()): string {
  if (addedAt === null) return "Date added unknown";
  const from = localToday(new Date(addedAt));
  const to = localToday(now);
  const days = daysBetween(from, to);
  // Below 0 when this device's clock is behind.
  if (days <= 0) return "Added today";
  const [fromYear, fromMonth, fromDay] = from.split("-").map(Number);
  const [toYear, toMonth, toDay] = to.split("-").map(Number);
  const months = (toYear - fromYear) * 12 + toMonth - fromMonth - (toDay < fromDay ? 1 : 0);
  if (months >= 12) return formatDuration(Math.floor(months / 12), "year");
  return months > 0 ? formatDuration(months, "month") : formatDuration(days, "day");
}

/**
 * A Game's dates once its Status becomes `next`. Becoming Playing fills in an empty Started, becoming
 * Complete sets Finished, and leaving Complete clears it. The same Status changes nothing.
 * With no `today` to go by, a date that would be set is left as it is.
 */
export function datesAfterStatusChange(
  game: Pick<Game, "status" | keyof GameDates>,
  next: GameStatus,
  today: string | null
): GameDates {
  const { status, startedOn, finishedOn } = game;
  if (next === status) return { startedOn, finishedOn };
  return {
    startedOn: next === "playing" ? (startedOn ?? today) : startedOn,
    finishedOn: next === "complete" ? (today ?? finishedOn) : status === "complete" ? null : finishedOn,
  };
}
