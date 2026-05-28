/** Dark red (0/10) → dark green (10/10) */
const RATING_RED = { r: 127, g: 29, b: 29 };
const RATING_GREEN = { r: 20, g: 83, b: 45 };
export const UNRATED_COLOR = "rgb(75, 85, 99)";

export function isRated(rating: number | null | undefined): rating is number {
  return rating !== null && rating !== undefined;
}

export function getRatingColor(rating: number): string {
  const t = Math.min(10, Math.max(0, rating)) / 10;
  const r = Math.round(RATING_RED.r + (RATING_GREEN.r - RATING_RED.r) * t);
  const g = Math.round(RATING_RED.g + (RATING_GREEN.g - RATING_RED.g) * t);
  const b = Math.round(RATING_RED.b + (RATING_GREEN.b - RATING_RED.b) * t);
  return `rgb(${r}, ${g}, ${b})`;
}
