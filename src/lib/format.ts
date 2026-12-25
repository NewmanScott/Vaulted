import { isRated } from "./rating";

export const NOT_RATED_LABEL = "Not rated";

/** One label for a game with no known release year, everywhere it shows. */
export function formatReleaseYear(year: number | null | undefined): string {
  return year ? String(year) : "Year unknown";
}

/** A whole-number Rating as "7 / 10", or "Not rated". */
export function formatRating(rating: number | null | undefined): string {
  return isRated(rating) ? `${rating} / 10` : NOT_RATED_LABEL;
}
