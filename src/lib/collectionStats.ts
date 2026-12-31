import { BreakdownRow, CollectionStats, DecadeCount, GAME_STATUSES, MonthCounts, RATING_MAX, WaitingGame } from "../types";

function isBreakdown(value: unknown): value is BreakdownRow[] {
  return (
    Array.isArray(value) &&
    value.every(
      (row: Partial<BreakdownRow> | null) =>
        (row?.id === null || typeof row?.id === "number") &&
        typeof row.name === "string" &&
        typeof row.count === "number" &&
        typeof row.ratedCount === "number" &&
        (row.averageRating === null || typeof row.averageRating === "number")
    )
  );
}

function isLastTwelveMonths(value: unknown): value is MonthCounts[] {
  return (
    Array.isArray(value) &&
    value.length === 12 &&
    value.every(
      (row: Partial<MonthCounts> | null) =>
        typeof row?.month === "string" && typeof row.added === "number" && typeof row.finished === "number"
    )
  );
}

function isDecades(value: unknown): value is DecadeCount[] {
  return (
    Array.isArray(value) &&
    value.every(
      (row: Partial<DecadeCount> | null) => typeof row?.decade === "number" && typeof row.count === "number"
    )
  );
}

function isWaitingGames(value: unknown): value is WaitingGame[] {
  return (
    Array.isArray(value) &&
    value.every(
      (game: Partial<WaitingGame> | null) =>
        typeof game?.igdbId === "number" &&
        typeof game.title === "string" &&
        (game.coverUrl === null || typeof game.coverUrl === "string") &&
        (game.addedAt === null || typeof game.addedAt === "string")
    )
  );
}

export function isCollectionStats(value: unknown): value is CollectionStats {
  if (!value || typeof value !== "object") return false;
  const stats = value as Record<string, unknown>;
  if (typeof stats.totalGames !== "number") return false;
  if (typeof stats.ratedCount !== "number") return false;
  if (typeof stats.unratedCount !== "number") return false;
  if (stats.completionRate !== null && typeof stats.completionRate !== "number") return false;
  if (typeof stats.finishedThisYear !== "number") return false;
  if (stats.averageRating !== null && typeof stats.averageRating !== "number") return false;
  if (!Array.isArray(stats.byRating) || stats.byRating.length !== RATING_MAX + 1) return false;
  if (!stats.byRating.every((count) => typeof count === "number")) return false;
  if (!isBreakdown(stats.byPlatform) || !isBreakdown(stats.byGenre)) return false;
  if (!isLastTwelveMonths(stats.byMonth) || typeof stats.undatedCount !== "number") return false;
  if (!isDecades(stats.byDecade) || typeof stats.noReleaseYearCount !== "number") return false;
  if (!isWaitingGames(stats.waitingLongest)) return false;
  if (!stats.byStatus || typeof stats.byStatus !== "object") return false;

  for (const status of GAME_STATUSES) {
    if (typeof (stats.byStatus as Record<string, unknown>)[status] !== "number") {
      return false;
    }
  }

  if (!("topRated" in stats)) return false;
  if (!("bottomRated" in stats)) return false;

  if (stats.topRated !== null) {
    if (!stats.topRated || typeof stats.topRated !== "object") return false;
    const topRated = stats.topRated as Record<string, unknown>;
    if (typeof topRated.title !== "string" || typeof topRated.rating !== "number") {
      return false;
    }
  }

  if (stats.bottomRated !== null) {
    if (!stats.bottomRated || typeof stats.bottomRated !== "object") return false;
    const bottomRated = stats.bottomRated as Record<string, unknown>;
    if (typeof bottomRated.title !== "string" || typeof bottomRated.rating !== "number") {
      return false;
    }
  }

  return true;
}
