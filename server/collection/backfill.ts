import type { Types } from "mongoose";
import { MAX_CATALOG_LOOKUP } from "../../src/types.ts";
import type { Catalog } from "../catalog/catalog.ts";
import { isCatalogId } from "./collection.ts";
import { GameModel, toGame } from "./gameModel.ts";

/** Counts of Games, not titles. */
export interface BackfillResult {
  updated: number;
  /** Already had both lists. */
  skipped: number;
  /** The Catalog didn't return the title, so a later run tries it again. */
  notFound: number;
  /** Not done because a batch failed: that batch and every one after it. */
  remaining: number;
  /** Why the batch failed. */
  error?: unknown;
}

/** Null matches a missing field too. An empty list means the Catalog lists none, so it isn't missing. */
const MISSING_LISTS = { $or: [{ genres: null }, { availablePlatforms: null }] };

/**
 * Saves Genres and available platforms from the Catalog on every player's Games that were added before
 * Vaulted kept them. Stops at the first batch that fails; running it again continues from there.
 */
export async function backfillGenresAndPlatforms(
  catalog: Catalog,
  { dryRun = false }: { dryRun?: boolean } = {}
): Promise<BackfillResult> {
  // The driver's own collection, not Mongoose, so that updatedAt stays as it is.
  const games = GameModel.collection;
  const missing = await games.find(MISSING_LISTS).project({ igdbId: 1, id: 1 }).toArray();
  const result: BackfillResult = {
    updated: 0,
    skipped: (await games.countDocuments()) - missing.length,
    notFound: 0,
    remaining: missing.length,
  };

  const gameIdsByTitle = new Map<number, Types.ObjectId[]>();
  for (const doc of missing) {
    const { igdbId } = toGame(doc);
    if (isCatalogId(igdbId)) {
      gameIdsByTitle.set(igdbId, [...(gameIdsByTitle.get(igdbId) ?? []), doc._id]);
    } else {
      result.notFound++;
      result.remaining--;
    }
  }

  const igdbIds = [...gameIdsByTitle.keys()];
  for (let start = 0; start < igdbIds.length; start += MAX_CATALOG_LOOKUP) {
    const batch = igdbIds.slice(start, start + MAX_CATALOG_LOOKUP);
    const gameIdsOf = (ids: number[]) => ids.flatMap((id) => gameIdsByTitle.get(id) ?? []);
    try {
      const titles = await catalog.lookup(batch);
      const found = gameIdsOf(titles.map((title) => title.igdbId)).length;
      if (dryRun || titles.length === 0) {
        result.updated += found;
      } else {
        const { modifiedCount } = await games.bulkWrite(
          titles.map(({ igdbId, genres, platforms }) => ({
            updateMany: {
              filter: { _id: { $in: gameIdsOf([igdbId]) }, ...MISSING_LISTS },
              update: { $set: { genres, availablePlatforms: platforms } },
            },
          }))
        );
        result.updated += modifiedCount;
      }
      const lookedUp = gameIdsOf(batch).length;
      result.notFound += lookedUp - found;
      result.remaining -= lookedUp;
    } catch (error) {
      return { ...result, error };
    }
  }
  return result;
}
