import type { Game, GameChanges, GameDates, GameStatus } from "../types";
import { datesAfterStatusChange } from "./gameDates";
import { STATUS_OPTIONS } from "./gameStatus";
import { isRated } from "./rating";

/** The part of a Game a card can change without opening Edit Game: Status and Rating, and the dates Status sets. */
export type QuickValues = Pick<Game, "status" | "rating" | keyof GameDates>;

/** Just those values of a Game, e.g. to put back on Undo. */
export function quickValues({ status, rating, startedOn, finishedOn }: QuickValues): QuickValues {
  return { status, rating, startedOn, finishedOn };
}

/** What the server will hold once it saves these changes, so the card can show it at once. */
export function valuesAfter(
  game: QuickValues,
  changes: Pick<GameChanges, "status" | "rating">,
  today: string
): QuickValues {
  const status = changes.status ?? game.status;
  return {
    status,
    rating: changes.rating !== undefined ? changes.rating : game.rating,
    ...datesAfterStatusChange(game, status, today),
  };
}

const statusLabel = (status: GameStatus) => STATUS_OPTIONS.find((option) => option.value === status)?.label ?? status;

/** The toast that confirms a change made from a card, e.g. "Marked Hades Complete and rated it 8." */
export function describeQuickChange(
  title: string,
  before: Pick<Game, "status" | "rating">,
  after: Pick<Game, "status" | "rating">
): string {
  const statusChanged = before.status !== after.status;
  const ratingChanged = before.rating !== after.rating;

  if (statusChanged && ratingChanged && isRated(after.rating)) {
    return `Marked ${title} ${statusLabel(after.status)} and rated it ${after.rating}.`;
  }
  if (statusChanged) return `Marked ${title} ${statusLabel(after.status)}.`;
  if (isRated(after.rating)) return `Rated ${title} ${after.rating}.`;
  return `Removed the Rating from ${title}.`;
}
