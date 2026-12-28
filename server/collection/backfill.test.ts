import mongoose from "mongoose";
import { describe, expect, it } from "vitest";
import type { Catalog, CatalogResult } from "../catalog/catalog.ts";
import { createFakeCatalog } from "../catalog/fakeCatalog.ts";
import { useTestDatabase } from "../testDatabase.ts";
import { backfillGenresAndPlatforms } from "./backfill.ts";
import { GameModel } from "./gameModel.ts";

useTestDatabase();

const PUZZLE = { id: 9, name: "Puzzle" };
const SWITCH = { id: 130, name: "Nintendo Switch" };

function title(igdbId: number, lists: Partial<CatalogResult> = {}): CatalogResult {
  return { igdbId, title: `Title ${igdbId}`, coverUrl: null, releaseYear: 2020, genres: [], platforms: [], ...lists };
}

/** A fake Catalog that records the ids of every lookup, and fails the lookup numbered `failOn`. */
function recordingCatalog(titles: CatalogResult[], failOn?: number) {
  const lookups: number[][] = [];
  const fake = createFakeCatalog(titles);
  const catalog: Catalog = {
    ...fake,
    async lookup(ids) {
      lookups.push([...ids]);
      if (lookups.length === failOn) throw new Error("IGDB is down");
      return fake.lookup(ids);
    },
  };
  return { catalog, lookups };
}

/** Games as they were saved before Genres and available platforms existed, each with its own player, bypassing the schema. */
async function addOldGames(igdbIds: number[], stored: Record<string, unknown> = {}) {
  await GameModel.collection.insertMany(
    igdbIds.map((igdbId) => ({
      userId: new mongoose.Types.ObjectId(),
      igdbId,
      title: `Title ${igdbId}`,
      status: "playing",
      ...stored,
    }))
  );
}

const storedGames = () => GameModel.collection.find().sort({ igdbId: 1 }).toArray();
const range = (length: number) => Array.from({ length }, (_, index) => index + 1);

describe("filling in Genres and available platforms", () => {
  it("saves both lists and changes nothing else, not even a sole platform as Platform", async () => {
    const own = {
      rating: 8,
      notes: "Mine",
      status: "complete",
      platformId: 6,
      startedOn: "2024-01-02",
      finishedOn: "2024-02-03",
      addedAt: new Date("2024-01-01"),
      updatedAt: new Date("2024-02-03"),
    };
    await addOldGames([1], own);
    await addOldGames([2]);
    const before = await storedGames();
    const { catalog } = recordingCatalog([1, 2].map((id) => title(id, { genres: [PUZZLE], platforms: [SWITCH] })));

    expect(await backfillGenresAndPlatforms(catalog)).toEqual({ updated: 2, skipped: 0, notFound: 0, remaining: 0 });

    expect(await storedGames()).toEqual(
      before.map((game) => ({ ...game, genres: [PUZZLE], availablePlatforms: [SWITCH] }))
    );
  });

  it("looks a title up once however many players have it", async () => {
    await addOldGames([1, 1, 1]);
    const { catalog, lookups } = recordingCatalog([title(1)]);

    expect(await backfillGenresAndPlatforms(catalog)).toMatchObject({ updated: 3 });
    expect(lookups).toEqual([[1]]);
  });

  it("looks up again only titles the Catalog didn't return, not ones it lists nothing for", async () => {
    await addOldGames([1, 2]);
    const { catalog, lookups } = recordingCatalog([title(1)]);

    expect(await backfillGenresAndPlatforms(catalog)).toEqual({ updated: 1, skipped: 0, notFound: 1, remaining: 0 });
    const [listedEmpty, notFound] = await storedGames();
    expect(listedEmpty).toMatchObject({ genres: [], availablePlatforms: [] });
    expect(notFound).not.toHaveProperty("genres");

    expect(await backfillGenresAndPlatforms(catalog)).toEqual({ updated: 0, skipped: 1, notFound: 1, remaining: 0 });
    expect(lookups).toEqual([[1, 2], [2]]);
  });

  it("finds the Catalog id of a Game stored under its old field name, and counts one with none as not found", async () => {
    await addOldGames([1], { igdbId: undefined, id: 1 });
    await addOldGames([2], { igdbId: undefined });
    const { catalog, lookups } = recordingCatalog([title(1)]);

    expect(await backfillGenresAndPlatforms(catalog)).toMatchObject({ updated: 1, notFound: 1 });
    expect(lookups).toEqual([[1]]);
  });

  it("stops at a failed batch, keeping earlier ones, and the next run continues from there", async () => {
    const titles = range(1100).map((id) => title(id));
    await addOldGames(range(1100));

    const failing = recordingCatalog(titles, 2);
    expect(await backfillGenresAndPlatforms(failing.catalog)).toEqual({
      updated: 500,
      skipped: 0,
      notFound: 0,
      remaining: 600,
      error: new Error("IGDB is down"),
    });

    const working = recordingCatalog(titles);
    expect(await backfillGenresAndPlatforms(working.catalog)).toEqual({
      updated: 600,
      skipped: 500,
      notFound: 0,
      remaining: 0,
    });
    expect(working.lookups.map((ids) => ids.length)).toEqual([500, 100]);
  });

  it("reports the same counts in a dry run, and writes nothing", async () => {
    await addOldGames([1, 1, 2]);
    await addOldGames([3], { genres: [], availablePlatforms: [] });
    const before = await storedGames();
    const { catalog } = recordingCatalog([title(1)]);

    const dryRun = await backfillGenresAndPlatforms(catalog, { dryRun: true });

    expect(dryRun).toEqual({ updated: 2, skipped: 1, notFound: 1, remaining: 0 });
    expect(await storedGames()).toEqual(before);
    expect(await backfillGenresAndPlatforms(catalog)).toEqual(dryRun);
  });
});
