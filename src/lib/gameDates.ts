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
