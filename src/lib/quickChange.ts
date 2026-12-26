import type { Game, GameStatus } from "../types";
import { STATUS_OPTIONS } from "./gameStatus";
import { isRated } from "./rating";

/** The part of a Game a card can change without opening Edit Game. */
export type QuickValues = Pick<Game, "status" | "rating">;

const statusLabel = (status: GameStatus) => STATUS_OPTIONS.find((option) => option.value === status)?.label ?? status;

/** The toast that confirms a change made from a card, e.g. "Marked Hades Complete and rated it 8." */
export function describeQuickChange(title: string, before: QuickValues, after: QuickValues): string {
  const statusChanged = before.status !== after.status;
  const ratingChanged = before.rating !== after.rating;

  if (statusChanged && ratingChanged && isRated(after.rating)) {
    return `Marked ${title} ${statusLabel(after.status)} and rated it ${after.rating}.`;
  }
  if (statusChanged) return `Marked ${title} ${statusLabel(after.status)}.`;
  if (isRated(after.rating)) return `Rated ${title} ${after.rating}.`;
  return `Removed the Rating from ${title}.`;
}
