import mongoose from "mongoose";
import { describe, expect, it } from "vitest";
import { collectionFor, titleTotals, type GameChanges } from "./collection.ts";
import { ensureGameIndexes, GameModel, migrateMissingStatuses } from "./gameModel.ts";
import { GAME_STATUSES, type GameStatus } from "../../src/types.ts";
import { useTestDatabase } from "../testDatabase.ts";

useTestDatabase();

function newUserId(): string {
  return new mongoose.Types.ObjectId().toString();
}

async function addGame(
  userId: string,
  igdbId: number,
  title: string,
  status: string,
  changes: { rating?: number | null; notes?: string } = {}
) {
  const collection = collectionFor(userId);
  const game = await collection.add({ igdbId, title, status });
  if (changes.rating !== undefined || changes.notes !== undefined) {
    return collection.update(String(game._id), changes);
  }
  return game;
}

/**
 * Stores a Game as it was saved before Status existed, bypassing the schema.
 * Pass `stored` to give it a stored value that is not one of the four Statuses.
 */
async function addGameSavedBeforeStatus(
  userId: string,
  igdbId: number,
  title: string,
  stored: { status?: unknown; addedAt?: null } = {}
) {
  await GameModel.collection.insertOne({
    userId: new mongoose.Types.ObjectId(userId),
    igdbId,
    title,
    rating: null,
    notes: "",
    addedAt: new Date(),
    ...stored,
  });
}

describe("migrating Games saved before Status existed", () => {
  it("gives a Game with no Status the Status Playing", async () => {
    const userId = newUserId();
    await addGameSavedBeforeStatus(userId, 1, "Legacy");

    await migrateMissingStatuses();

    const playing = await collectionFor(userId).list({ status: "playing" });
    expect(playing.games.map((game) => game.title)).toEqual(["Legacy"]);
  });

  it("gives Playing to a Game whose stored Status is null, empty or not one of the four", async () => {
    const userId = newUserId();
    await addGameSavedBeforeStatus(userId, 1, "Null", { status: null });
    await addGameSavedBeforeStatus(userId, 2, "Empty", { status: "" });
    await addGameSavedBeforeStatus(userId, 3, "Unknown", { status: "finished" });

    expect(await migrateMissingStatuses()).toBe(3);

    const all = await collectionFor(userId).list({ sort: "title", order: "asc" });
    expect(all.games.map((game) => [game.title, game.status])).toEqual([
      ["Empty", "playing"],
      ["Null", "playing"],
      ["Unknown", "playing"],
    ]);
    const stats = await collectionFor(userId).stats();
    expect(stats.totalGames).toBe(3);
    expect(stats.byStatus.playing).toBe(3);
  });

  it("changes nothing when run a second time, and leaves Games that have a Status alone", async () => {
    const userId = newUserId();
    await addGameSavedBeforeStatus(userId, 1, "Legacy");
    await addGame(userId, 2, "Planned", "backlog");

    expect(await migrateMissingStatuses()).toBe(1);
    const afterFirstRun = await collectionFor(userId).list({ sort: "title", order: "asc" });

    expect(await migrateMissingStatuses()).toBe(0);
    const afterSecondRun = await collectionFor(userId).list({ sort: "title", order: "asc" });

    expect(afterSecondRun).toEqual(afterFirstRun);
    expect(afterSecondRun.games.map((game) => [game.title, game.status])).toEqual([
      ["Legacy", "playing"],
      ["Planned", "backlog"],
    ]);
  });

  it("never shows a Game saved without a Status under the Backlog tab", async () => {
    const userId = newUserId();
    await addGameSavedBeforeStatus(userId, 1, "Legacy");
    await addGame(userId, 2, "Planned", "backlog");

    const beforeMigration = await collectionFor(userId).list({ status: "backlog" });
    await migrateMissingStatuses();
    const afterMigration = await collectionFor(userId).list({ status: "backlog" });

    expect(beforeMigration.games.map((game) => game.title)).toEqual(["Planned"]);
    expect(afterMigration.games.map((game) => game.title)).toEqual(["Planned"]);
  });

  it("keeps Stats counts by Status equal to what each Status tab shows", async () => {
    const userId = newUserId();
    await addGameSavedBeforeStatus(userId, 1, "Legacy");
    await addGame(userId, 2, "Current", "playing");
    await addGame(userId, 3, "Planned", "backlog");
    await addGame(userId, 4, "Finished", "complete");

    const collection = collectionFor(userId);
    async function countsByTab() {
      const lists = await Promise.all(GAME_STATUSES.map((status) => collection.list({ status })));
      return Object.fromEntries(GAME_STATUSES.map((status, i) => [status, lists[i].total]));
    }

    expect((await collection.stats()).byStatus).toEqual(await countsByTab());

    await migrateMissingStatuses();

    const stats = await collection.stats();
    expect(stats.byStatus).toEqual(await countsByTab());
    expect(stats.byStatus).toEqual({ playing: 2, complete: 1, backlog: 1, dropped: 0 });
    expect(stats.totalGames).toBe(4);
  });
});

describe("stats (characterisation)", () => {
  it("reports an empty Collection", async () => {
    const stats = await collectionFor(newUserId()).stats();

    expect(stats).toEqual({
      totalGames: 0,
      byStatus: { playing: 0, complete: 0, backlog: 0, dropped: 0 },
      ratedCount: 0,
      unratedCount: 0,
      averageRating: null,
      byRating: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      topRated: null,
      bottomRated: null,
      completionRate: null,
      finishedThisYear: 0,
      byPlatform: [],
      byGenre: [],
      byMonth: expect.any(Array),
      undatedCount: 0,
      byDecade: [],
      noReleaseYearCount: 0,
      waitingLongest: [],
    });
  });

  it("reports a mixed Collection", async () => {
    const userId = newUserId();
    await addGame(userId, 1, "Alpha", "playing", { rating: 8 });
    await addGame(userId, 2, "Bravo", "complete", { rating: 5, notes: "great ending" });
    await addGame(userId, 3, "Charlie", "backlog");
    await addGame(userId, 4, "Delta", "dropped", { notes: "   " });

    const stats = await collectionFor(userId).stats();

    expect(stats).toEqual({
      totalGames: 4,
      byStatus: { playing: 1, complete: 1, backlog: 1, dropped: 1 },
      ratedCount: 2,
      unratedCount: 2,
      averageRating: 6.5,
      byRating: [0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0],
      topRated: { title: "Alpha", rating: 8 },
      bottomRated: { title: "Bravo", rating: 5 },
      completionRate: 50,
      finishedThisYear: 0,
      byPlatform: [{ id: null, name: "Not set", count: 4, ratedCount: 2, averageRating: 6.5 }],
      byGenre: [{ id: null, name: "Not set", count: 4, ratedCount: 2, averageRating: 6.5 }],
      byMonth: expect.any(Array),
      undatedCount: 1,
      byDecade: [],
      noReleaseYearCount: 4,
      waitingLongest: [{ igdbId: expect.any(Number), title: expect.any(String), coverUrl: null, addedAt: expect.any(String) }],
    });
  });

  it("reports a fully rated Collection, breaking Rating ties by title", async () => {
    const userId = newUserId();
    await addGame(userId, 1, "Zulu", "playing", { rating: 8 });
    await addGame(userId, 2, "Yankee", "playing", { rating: 8 });
    await addGame(userId, 3, "Xray", "complete", { rating: 7 });

    const stats = await collectionFor(userId).stats();

    expect(stats).toEqual({
      totalGames: 3,
      byStatus: { playing: 2, complete: 1, backlog: 0, dropped: 0 },
      ratedCount: 3,
      unratedCount: 0,
      averageRating: 7.7,
      byRating: [0, 0, 0, 0, 0, 0, 0, 1, 2, 0, 0],
      topRated: { title: "Yankee", rating: 8 },
      bottomRated: { title: "Xray", rating: 7 },
      completionRate: 100,
      finishedThisYear: 0,
      byPlatform: [{ id: null, name: "Not set", count: 3, ratedCount: 3, averageRating: 7.7 }],
      byGenre: [{ id: null, name: "Not set", count: 3, ratedCount: 3, averageRating: 7.7 }],
      byMonth: expect.any(Array),
      undatedCount: 1,
      byDecade: [],
      noReleaseYearCount: 3,
      waitingLongest: [],
    });
  });

  it("counts a Rating of 0 as a Rating, and leaves out Games that are not rated", async () => {
    const userId = newUserId();
    await addGame(userId, 1, "Alpha", "playing", { rating: 0 });
    await addGame(userId, 2, "Bravo", "playing", { rating: 0 });
    await addGame(userId, 3, "Charlie", "playing", { rating: 10 });
    await addGame(userId, 4, "Delta", "playing");
    await addGame(newUserId(), 1, "Alpha", "playing", { rating: 4 });

    expect(await collectionFor(userId).stats()).toMatchObject({
      byRating: [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
      ratedCount: 3,
      unratedCount: 1,
      averageRating: 3.3,
      bottomRated: { title: "Alpha", rating: 0 },
    });
  });
});

describe("Stats by month", () => {
  interface MonthGame {
    addedAt: string;
    status?: GameStatus;
    finishedOn?: string;
  }

  async function monthsOf(games: MonthGame[], timeZone: unknown, now: string, userId = newUserId()) {
    for (const [i, { addedAt, status = "backlog", finishedOn = null }] of games.entries()) {
      await GameModel.create({ userId, igdbId: i + 1, title: `Game ${i + 1}`, status, finishedOn, addedAt });
    }
    return collectionFor(userId).stats({ timeZone }, new Date(now));
  }

  it("covers the last 12 months across a year boundary, with 0 for empty months", async () => {
    const { byMonth } = await monthsOf(
      [
        { addedAt: "2025-03-31T12:00:00Z" },
        { addedAt: "2025-04-01T12:00:00Z" },
        { addedAt: "2025-12-31T12:00:00Z", status: "complete", finishedOn: "2026-01-01" },
        { addedAt: "2020-01-01T12:00:00Z", status: "complete", finishedOn: "2025-12-31" },
        { addedAt: "2020-01-01T12:00:00Z", status: "complete", finishedOn: "2025-03-31" },
        { addedAt: "2026-03-10T12:00:00Z" },
      ],
      "UTC",
      "2026-03-15T12:00:00Z"
    );
    expect(byMonth).toEqual([
      { month: "2025-04", added: 1, finished: 0 },
      { month: "2025-05", added: 0, finished: 0 },
      { month: "2025-06", added: 0, finished: 0 },
      { month: "2025-07", added: 0, finished: 0 },
      { month: "2025-08", added: 0, finished: 0 },
      { month: "2025-09", added: 0, finished: 0 },
      { month: "2025-10", added: 0, finished: 0 },
      { month: "2025-11", added: 0, finished: 0 },
      { month: "2025-12", added: 1, finished: 1 },
      { month: "2026-01", added: 0, finished: 1 },
      { month: "2026-02", added: 0, finished: 0 },
      { month: "2026-03", added: 1, finished: 0 },
    ]);
  });

  it.each([
    // Midnight on New Year's Day in Auckland is 11:00 UTC the day before.
    ["Pacific/Auckland", "2025-12-31T10:59:00Z", "2025-12-31T11:00:00Z"],
    ["America/New_York", "2026-01-01T04:59:00Z", "2026-01-01T05:00:00Z"],
  ])("puts an added Game, and this month, where the player is: %s", async (timeZone, before, after) => {
    const { byMonth } = await monthsOf([{ addedAt: before }, { addedAt: after }, { addedAt: after }], timeZone, after);
    expect(byMonth.slice(-2)).toEqual([
      { month: "2025-12", added: 1, finished: 0 },
      { month: "2026-01", added: 2, finished: 0 },
    ]);
    expect((await monthsOf([], timeZone, before)).byMonth.at(-1)!.month).toBe("2025-12");
  });

  it.each([undefined, "", "Mars/Olympus", ["UTC"]])("goes by UTC when the time zone is %j", async (timeZone) => {
    const { byMonth } = await monthsOf([{ addedAt: "2025-12-31T23:59:00Z" }], timeZone, "2026-01-01T00:00:00Z");
    expect(byMonth.slice(-2).map(({ added }) => added)).toEqual([1, 0]);
  });

  it("counts as finished only Complete Games, and says how many of those have no Finished date", async () => {
    const addedAt = "2020-01-01T12:00:00Z";
    const { byMonth, undatedCount } = await monthsOf(
      [
        { addedAt, status: "complete", finishedOn: "2026-03-01" },
        { addedAt, status: "dropped", finishedOn: "2026-03-01" },
        { addedAt, status: "complete" },
        { addedAt, status: "playing" },
      ],
      "UTC",
      "2026-03-15T12:00:00Z"
    );
    expect(byMonth.at(-1)).toEqual({ month: "2026-03", added: 0, finished: 1 });
    expect(undatedCount).toBe(1);
  });

  it.each([
    ["UTC", 2],
    ["Pacific/Auckland", 3],
  ])("counts the Complete Games finished in the year it is where the player is: %s", async (timeZone, expected) => {
    const addedAt = "2020-01-01T12:00:00Z";
    const { finishedThisYear } = await monthsOf(
      [
        { addedAt, status: "complete", finishedOn: "2024-12-31" },
        { addedAt, status: "complete", finishedOn: "2025-01-01" },
        { addedAt, status: "complete", finishedOn: "2025-12-31" },
        { addedAt, status: "dropped", finishedOn: "2025-06-01" },
        { addedAt, status: "complete" },
        { addedAt, status: "complete", finishedOn: "2026-01-01" },
        // Later than this month in Auckland, but in the same year.
        { addedAt, status: "complete", finishedOn: "2026-02-01" },
        { addedAt, status: "complete", finishedOn: "2026-12-31" },
      ],
      timeZone,
      "2025-12-31T12:00:00Z"
    );
    expect(finishedThisYear).toBe(expected);
  });

  it("never includes another user's Games", async () => {
    const now = "2026-03-15T12:00:00Z";
    await monthsOf([{ addedAt: now, status: "complete" }], "UTC", now);
    const { byMonth, undatedCount } = await monthsOf([], "UTC", now);
    expect(byMonth.at(-1)!.added).toBe(0);
    expect(undatedCount).toBe(0);
  });
});

describe("Stats by release decade", () => {
  async function decadesOf(years: unknown[]) {
    const userId = newUserId();
    for (const [i, releaseYear] of years.entries()) {
      await collectionFor(userId).add({ igdbId: i + 1, title: `Game ${i + 1}`, releaseYear, status: "backlog" });
    }
    const { byDecade, noReleaseYearCount } = await collectionFor(userId).stats();
    return { byDecade, noReleaseYearCount };
  }

  it("counts Games from the oldest decade to the newest, keeping empty ones between", async () => {
    expect(await decadesOf([2020, 1989, 2019, 1980, 2010])).toEqual({
      byDecade: [
        { decade: 1980, count: 2 },
        { decade: 1990, count: 0 },
        { decade: 2000, count: 0 },
        { decade: 2010, count: 2 },
        { decade: 2020, count: 1 },
      ],
      noReleaseYearCount: 0,
    });
  });

  it("leaves out Games with no release year, and counts them apart", async () => {
    expect(await decadesOf([null, 1998, undefined])).toEqual({
      byDecade: [{ decade: 1990, count: 1 }],
      noReleaseYearCount: 2,
    });
    expect(await decadesOf([null])).toEqual({ byDecade: [], noReleaseYearCount: 1 });
  });

  it("takes a number that can't be a release year as none, however large", async () => {
    expect(await decadesOf([-1e12, 0, 1998, 1e12])).toEqual({
      byDecade: [{ decade: 1990, count: 1 }],
      noReleaseYearCount: 3,
    });
  });

  it("reads the release year of a Game saved under its old field name", async () => {
    const userId = newUserId();
    await GameModel.collection.insertOne({
      userId: new mongoose.Types.ObjectId(userId),
      igdbId: 1,
      title: "Legacy",
      status: "backlog",
      year: 2004,
    });
    expect(await collectionFor(userId).stats()).toMatchObject({
      byDecade: [{ decade: 2000, count: 1 }],
      noReleaseYearCount: 0,
    });
  });
});

describe("Completion rate", () => {
  it.each<[string, GameStatus[], number | null]>([
    ["nothing is Complete or Dropped", ["playing", "backlog"], null],
    ["none is Complete", ["dropped", "dropped", "playing"], 0],
    ["some are Complete", ["complete", "complete", "dropped", "playing", "backlog"], 67],
    ["all are Complete", ["complete", "complete", "backlog"], 100],
  ])("is a whole percentage of the Complete and Dropped Games when %s", async (_case, statuses, rate) => {
    const userId = newUserId();
    for (const [i, status] of statuses.entries()) await addGame(userId, i + 1, `Game ${i + 1}`, status);

    expect((await collectionFor(userId).stats()).completionRate).toBe(rate);
  });
});

describe("Stats by Rating", () => {
  it("counts a fraction saved before Ratings had to be whole at the nearest Rating", async () => {
    const userId = newUserId();
    const game = await addGame(userId, 1, "Alpha", "playing");
    await GameModel.collection.updateOne({ _id: new mongoose.Types.ObjectId(String(game._id)) }, { $set: { rating: 7.6 } });

    expect(await collectionFor(userId).stats()).toMatchObject({
      byRating: [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0],
      ratedCount: 1,
      averageRating: 7.6,
    });
  });
});

describe("Stats by Platform and Genre", () => {
  const PC = { id: 6, name: "PC" };
  const SWITCH = { id: 130, name: "Switch" };
  const PS5 = { id: 167, name: "PlayStation 5" };
  const PUZZLE = { id: 9, name: "Puzzle" };
  const ADVENTURE = { id: 31, name: "Adventure" };

  let igdbId = 0;
  async function add(userId: string, game: { platforms?: object[]; genres?: object[]; rating?: number }) {
    const collection = collectionFor(userId);
    const { rating, ...lists } = game;
    igdbId++;
    const added = await collection.add({ igdbId, title: `Game ${igdbId}`, status: "backlog", ...lists });
    if (rating !== undefined) await collection.update(String(added._id), { rating });
  }

  it("counts Games by the Platform chosen, most first, then by name, with Not set last", async () => {
    const userId = newUserId();
    await add(userId, { platforms: [SWITCH] });
    await add(userId, { platforms: [PS5] });
    await add(userId, { platforms: [PC] });
    await add(userId, { platforms: [PC] });
    // Available on both, but the player chose neither.
    for (let i = 0; i < 3; i++) await add(userId, { platforms: [PC, SWITCH] });
    await add(newUserId(), { platforms: [SWITCH] });

    const { byPlatform, totalGames } = await collectionFor(userId).stats();

    expect(byPlatform.map(({ id, name, count }) => [id, name, count])).toEqual([
      [6, "PC", 2],
      [167, "PlayStation 5", 1],
      [130, "Switch", 1],
      [null, "Not set", 3],
    ]);
    expect(totalGames).toBe(7);
  });

  it("counts a Game once in each of its Genres, even one listed twice", async () => {
    const userId = newUserId();
    await add(userId, { genres: [PUZZLE, ADVENTURE], rating: 9 });
    await add(userId, { genres: [ADVENTURE, ADVENTURE], rating: 4 });

    expect((await collectionFor(userId).stats()).byGenre).toEqual([
      { ...ADVENTURE, count: 2, ratedCount: 2, averageRating: 6.5 },
      { ...PUZZLE, count: 1, ratedCount: 1, averageRating: 9 },
    ]);
  });

  it("averages to one decimal place, counting a Rating of 0 and leaving out Not rated Games", async () => {
    const userId = newUserId();
    for (const rating of [0, 5, 6, undefined]) await add(userId, { platforms: [PC], genres: [PUZZLE], rating });
    await add(userId, { platforms: [SWITCH], rating: 0 });
    await add(userId, { platforms: [PS5] });

    const { byPlatform, byGenre } = await collectionFor(userId).stats();

    expect(byPlatform).toEqual([
      { ...PC, count: 4, ratedCount: 3, averageRating: 3.7 },
      { ...PS5, count: 1, ratedCount: 0, averageRating: null },
      { ...SWITCH, count: 1, ratedCount: 1, averageRating: 0 },
    ]);
    expect(byGenre).toEqual([
      { ...PUZZLE, count: 4, ratedCount: 3, averageRating: 3.7 },
      { id: null, name: "Not set", count: 2, ratedCount: 1, averageRating: 0 },
    ]);
  });

  it("keeps a renamed Platform or Genre in one row, under its name on the Game added last", async () => {
    const userId = newUserId();
    await add(userId, { platforms: [{ id: 6, name: "Windows" }], genres: [{ id: 9, name: "Zebra" }] });
    await add(userId, { platforms: [PC], genres: [PUZZLE] });

    const { byPlatform, byGenre } = await collectionFor(userId).stats();

    expect(byPlatform).toEqual([{ ...PC, count: 2, ratedCount: 0, averageRating: null }]);
    expect(byGenre).toEqual([{ ...PUZZLE, count: 2, ratedCount: 0, averageRating: null }]);
  });

  it("counts Games saved before Genres and Platform existed as Not set", async () => {
    const userId = newUserId();
    await addGameSavedBeforeStatus(userId, 1, "Legacy", { status: "playing" });
    await add(userId, {});

    const { byPlatform, byGenre } = await collectionFor(userId).stats();

    const notSet = [{ id: null, name: "Not set", count: 2, ratedCount: 0, averageRating: null }];
    expect(byPlatform).toEqual(notSet);
    expect(byGenre).toEqual(notSet);
  });
});

describe("isolation between users", () => {
  it("never includes another user's Games", async () => {
    const alice = newUserId();
    const bob = newUserId();
    const alicesGame = await addGame(alice, 1, "Alpha", "playing", { rating: 9 });
    await addGame(bob, 2, "Bravo", "backlog");

    const bobsList = await collectionFor(bob).list({});
    expect(bobsList.games.map((game) => game.title)).toEqual(["Bravo"]);
    expect(bobsList.total).toBe(1);

    const bobsStats = await collectionFor(bob).stats();
    expect(bobsStats.totalGames).toBe(1);
    expect(bobsStats.topRated).toBeNull();

    await expect(collectionFor(bob).update(String(alicesGame._id), { rating: 1 })).rejects.toMatchObject({
      code: "not_found",
    });
    await expect(collectionFor(bob).remove(String(alicesGame._id))).rejects.toMatchObject({
      code: "not_found",
    });

    const alicesList = await collectionFor(alice).list({});
    expect(alicesList.games).toHaveLength(1);
    expect(alicesList.games[0].rating).toBe(9);
  });

  it("lets two users add the same Catalog title", async () => {
    await addGame(newUserId(), 42, "Shared", "playing");
    await expect(addGame(newUserId(), 42, "Shared", "playing")).resolves.toMatchObject({ igdbId: 42 });
  });
});

describe("list", () => {
  it("pages the sorted Collection", async () => {
    const userId = newUserId();
    for (let i = 1; i <= 14; i++) {
      await addGame(userId, i, `Game ${String(i).padStart(2, "0")}`, "playing");
    }

    const page2 = await collectionFor(userId).list({ page: "2", limit: "10", sort: "title", order: "asc" });

    expect(page2.total).toBe(14);
    expect(page2.pages).toBe(2);
    expect(page2.currentPage).toBe(2);
    expect(page2.games.map((game) => game.title)).toEqual(["Game 11", "Game 12", "Game 13", "Game 14"]);
  });

  it("filters by Status", async () => {
    const userId = newUserId();
    await addGame(userId, 1, "Alpha", "playing");
    await addGame(userId, 2, "Bravo", "complete");

    const result = await collectionFor(userId).list({ status: "complete" });

    expect(result.games.map((game) => game.title)).toEqual(["Bravo"]);
  });

  describe("falls back to the defaults (added-at descending, page 1, 10 per page)", () => {
    async function addFourteenGamesInOrder(userId: string) {
      for (let i = 1; i <= 14; i++) {
        await addGame(userId, i, `Game ${String(i).padStart(2, "0")}`, "playing");
      }
    }
    const newestFirstPage1 = ["14", "13", "12", "11", "10", "09", "08", "07", "06", "05"].map(
      (n) => `Game ${n}`
    );

    it.each([
      ["an unknown sort field", { sort: "password" }],
      ["an unknown order", { order: "sideways" }],
      ["a page of abc", { page: "abc" }],
      ["a page of -3", { page: "-3" }],
      ["a page size of 7", { limit: "7" }],
      ["the old page size of 12", { limit: "12" }],
      ["the old page size of 48", { limit: "48" }],
      ["the old page size of 96", { limit: "96" }],
    ])("for %s", async (_label, query) => {
      const userId = newUserId();
      await addFourteenGamesInOrder(userId);

      const result = await collectionFor(userId).list(query);

      expect(result.games.map((game) => game.title)).toEqual(newestFirstPage1);
      expect(result.total).toBe(14);
      expect(result.pages).toBe(2);
      expect(result.currentPage).toBe(1);
    });
  });

  describe("sorts by added-at, Rating and title in both directions", () => {
    // Added in the order Bravo, Charlie, Alpha, rated 9, 3 and 6.
    async function sortedTitles(sort: string, order: string) {
      const userId = newUserId();
      await addGame(userId, 1, "Bravo", "playing", { rating: 9 });
      await addGame(userId, 2, "Charlie", "playing", { rating: 3 });
      await addGame(userId, 3, "Alpha", "playing", { rating: 6 });
      const result = await collectionFor(userId).list({ sort, order });
      return result.games.map((game) => game.title);
    }

    it.each([
      ["addedAt", "asc", ["Bravo", "Charlie", "Alpha"]],
      ["addedAt", "desc", ["Alpha", "Charlie", "Bravo"]],
      ["rating", "asc", ["Charlie", "Alpha", "Bravo"]],
      ["rating", "desc", ["Bravo", "Alpha", "Charlie"]],
      ["title", "asc", ["Alpha", "Bravo", "Charlie"]],
      ["title", "desc", ["Charlie", "Bravo", "Alpha"]],
    ])("by %s %s", async (sort, order, expected) => {
      expect(await sortedTitles(sort, order)).toEqual(expected);
    });
  });

  it.each([
    [10, 10, 6],
    [50, 50, 2],
    [100, 60, 1],
  ])("honours a page size of %i", async (limit, shown, pages) => {
    const userId = newUserId();
    for (let i = 1; i <= 60; i++) {
      await addGame(userId, i, `Game ${i}`, "playing");
    }

    const result = await collectionFor(userId).list({ limit: String(limit) });

    expect(result.games).toHaveLength(shown);
    expect(result.total).toBe(60);
    expect(result.pages).toBe(pages);
  });

  it("shows every Status for the filter all, and every Status for an unknown one", async () => {
    const userId = newUserId();
    await addGame(userId, 1, "Alpha", "playing");
    await addGame(userId, 2, "Bravo", "dropped");

    for (const status of ["all", "finished"]) {
      const result = await collectionFor(userId).list({ status, sort: "title", order: "asc" });
      expect(result.games.map((game) => game.title)).toEqual(["Alpha", "Bravo"]);
    }
  });

  describe("searches titles literally, ignoring case", () => {
    async function searchTitles(search: string) {
      const userId = newUserId();
      await addGame(userId, 1, "Half-Life (2004)", "playing");
      await addGame(userId, 2, "Half-Life 2", "playing");
      await addGame(userId, 3, "What.*Ever", "playing");
      await addGame(userId, 4, "Whatever", "playing");
      const result = await collectionFor(userId).list({ search, sort: "title", order: "asc" });
      return result.games.map((game) => game.title);
    }

    it("finds a title containing brackets", async () => {
      expect(await searchTitles("Half-Life (2004)")).toEqual(["Half-Life (2004)"]);
    });

    it("ignores case", async () => {
      expect(await searchTitles("half-life (2004)")).toEqual(["Half-Life (2004)"]);
    });

    it("matches .* as those characters, not as a pattern", async () => {
      expect(await searchTitles(".*")).toEqual(["What.*Ever"]);
    });

    it("matches a lone ( without erroring", async () => {
      expect(await searchTitles("(")).toEqual(["Half-Life (2004)"]);
    });
  });
});

describe("add, update and remove", () => {
  const invalidStatus = { code: "invalid", message: "Status must be Playing, Complete, Backlog or Dropped" };

  it("reports a duplicate Game", async () => {
    const userId = newUserId();
    await addGame(userId, 1, "Alpha", "playing");

    await expect(addGame(userId, 1, "Alpha", "playing")).rejects.toMatchObject({
      code: "duplicate",
      message: "This game is already in your collection",
    });
  });

  it("reports a duplicate Game that slips past the pre-check", async () => {
    const userId = newUserId();
    const collection = collectionFor(userId);

    const results = await Promise.allSettled([
      collection.add({ igdbId: 7, title: "Race", status: "playing" }),
      collection.add({ igdbId: 7, title: "Race", status: "playing" }),
    ]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const [rejected] = results.filter((r) => r.status === "rejected");
    expect((rejected as PromiseRejectedResult).reason).toMatchObject({
      code: "duplicate",
      message: "This game is already in your collection",
    });
  });

  describe("rejects a Game without a Catalog id or title, with a clear message", () => {
    it.each([
      ["no Catalog id", { title: "No id" }],
      ["a Catalog id of abc", { igdbId: "abc", title: "Alpha" }],
      ["a Catalog id of 1.5", { igdbId: 1.5, title: "Alpha" }],
      ["no title", { igdbId: 1 }],
      ["a blank title", { igdbId: 1, title: "   " }],
      ["a title that is not text", { igdbId: 1, title: { $gt: "" } }],
    ])("for %s", async (_label, game) => {
      const collection = collectionFor(newUserId());

      await expect(collection.add({ ...game, status: "playing" })).rejects.toMatchObject({
        code: "invalid",
        message: "A Catalog id and a title are required",
      });
      expect((await collection.list({})).total).toBe(0);
    });
  });

  it.each([
    ["no Status", undefined],
    ["an unknown Status", "finished"],
  ])("rejects a Game with %s, with a clear message", async (_label, status) => {
    const collection = collectionFor(newUserId());

    await expect(collection.add({ igdbId: 1, title: "Alpha", status })).rejects.toMatchObject(invalidStatus);
  });

  it("saves a Game's title without surrounding spaces", async () => {
    await expect(
      collectionFor(newUserId()).add({ igdbId: 1, title: "  Alpha ", status: "playing" })
    ).resolves.toMatchObject({ title: "Alpha" });
  });

  it("rejects Notes over 500 characters and an unknown Status, with a clear message", async () => {
    const userId = newUserId();
    const game = await addGame(userId, 1, "Alpha", "playing");
    const collection = collectionFor(userId);
    const id = String(game._id);

    await expect(collection.update(id, { notes: "x".repeat(501) })).rejects.toMatchObject({
      code: "invalid",
      message: "Notes cannot exceed 500 characters",
    });
    await expect(collection.update(id, { notes: 42 })).rejects.toMatchObject({
      code: "invalid",
      message: "Notes must be text",
    });
    await expect(collection.update(id, { status: "finished" })).rejects.toMatchObject(invalidStatus);
    await expect(collection.update(id, { notes: "x".repeat(500) })).resolves.toMatchObject({
      notes: "x".repeat(500),
    });
  });

  describe("rejects a Rating that is not a whole number from 0 to 10, with a clear message", () => {
    it.each([7.5, -1, 11, "7", true])("rejects %j", async (rating) => {
      const userId = newUserId();
      const game = await addGame(userId, 1, "Alpha", "playing", { rating: 4 });
      const collection = collectionFor(userId);

      await expect(collection.update(String(game._id), { rating })).rejects.toMatchObject({
        code: "invalid",
        message: "Rating must be a whole number from 0 to 10, or Not rated",
      });
      expect((await collection.list({})).games[0].rating).toBe(4);
    });
  });

  describe("reports a Game that does not exist as not found", () => {
    it.each([
      ["an id no Game has", () => new mongoose.Types.ObjectId().toString()],
      ["a malformed id", () => "not-an-id"],
    ])("for %s", async (_label, makeId) => {
      const collection = collectionFor(newUserId());
      const notFound = { code: "not_found", message: "Game not found" };

      await expect(collection.update(makeId(), { rating: 5 })).rejects.toMatchObject(notFound);
      await expect(collection.remove(makeId())).rejects.toMatchObject(notFound);
    });
  });

  it("updates and clears a Rating", async () => {
    const userId = newUserId();
    const game = await addGame(userId, 1, "Alpha", "playing");
    const collection = collectionFor(userId);

    await expect(collection.update(String(game._id), { rating: 6, status: "complete" })).resolves.toMatchObject({
      rating: 6,
      status: "complete",
    });
    await expect(collection.update(String(game._id), { rating: null })).resolves.toMatchObject({ rating: null });
  });

  it("removes a Game", async () => {
    const userId = newUserId();
    const game = await addGame(userId, 1, "Alpha", "playing");

    await collectionFor(userId).remove(String(game._id));

    expect((await collectionFor(userId).list({})).total).toBe(0);
  });
});

describe("statusesOf", () => {
  it("names the Status of each Catalog id already in the Collection, and skips the rest", async () => {
    const userId = newUserId();
    await addGame(userId, 1, "Alpha", "backlog");
    await addGame(userId, 2, "Beta", "complete");
    await addGame(newUserId(), 3, "Someone else's", "playing");

    const found = await collectionFor(userId).statusesOf([1, 2, 3, 4]);

    expect(found.sort((a, b) => a.igdbId - b.igdbId)).toEqual([
      { igdbId: 1, status: "backlog" },
      { igdbId: 2, status: "complete" },
    ]);
  });

  it("answers nothing for no ids, and ignores ids that are not Catalog ids", async () => {
    const userId = newUserId();
    await addGame(userId, 1, "Alpha", "playing");

    await expect(collectionFor(userId).statusesOf([])).resolves.toEqual([]);
    await expect(collectionFor(userId).statusesOf(["1", -1, 1.5, { $gt: 0 }])).resolves.toEqual([]);
  });
});

describe("title totals", () => {
  it("counts every player's Game of the title by Status, and averages the rated ones", async () => {
    await addGame(newUserId(), 1, "Alpha", "playing", { rating: 9 });
    await addGame(newUserId(), 1, "Alpha", "complete", { rating: 8 });
    await addGame(newUserId(), 1, "Alpha", "complete", { rating: 0 });
    await addGame(newUserId(), 1, "Alpha", "dropped");
    await addGame(newUserId(), 2, "Beta", "backlog", { rating: 10 });

    await expect(titleTotals(1)).resolves.toEqual({
      playerCount: 4,
      byStatus: { playing: 1, complete: 2, backlog: 0, dropped: 1 },
      ratedCount: 3,
      averageRating: 5.7,
    });
  });

  it("keeps the average back until three players have rated the title, however many have it", async () => {
    for (const rating of [9, 7, null, null]) await addGame(newUserId(), 1, "Alpha", "playing", { rating });
    await expect(titleTotals(1)).resolves.toMatchObject({ playerCount: 4, ratedCount: 2, averageRating: null });

    await addGame(newUserId(), 1, "Alpha", "playing", { rating: 8 });
    await expect(titleTotals(1)).resolves.toMatchObject({ playerCount: 5, ratedCount: 3, averageRating: 8 });
  });

  it("is all zeros for a title no player has", async () => {
    await expect(titleTotals(1)).resolves.toEqual({
      playerCount: 0,
      byStatus: { playing: 0, complete: 0, backlog: 0, dropped: 0 },
      ratedCount: 0,
      averageRating: null,
    });
  });

  it("finds the Games by an index on the Catalog id, also where the old unique one was", async () => {
    await GameModel.collection.dropIndexes();
    await GameModel.collection.createIndex({ igdbId: 1 }, { unique: true });
    await ensureGameIndexes();

    await addGame(newUserId(), 1, "Alpha", "playing");
    await addGame(newUserId(), 1, "Alpha", "playing");
    await addGame(newUserId(), 2, "Beta", "playing");
    const plan = await GameModel.find({ igdbId: 1 }).explain("executionStats");
    expect(plan).toMatchObject({ executionStats: { nReturned: 2, totalDocsExamined: 2 } });
  });
});

describe("Started and Finished", () => {
  const empty = { startedOn: null, finishedOn: null };

  it.each([
    ["playing", { startedOn: "2026-03-10", finishedOn: null }],
    ["complete", empty],
    ["backlog", empty],
    ["dropped", empty],
  ])("dates a Game added as %s", async (status, dates) => {
    const collection = collectionFor(newUserId());

    await expect(
      collection.add({ igdbId: 1, title: "Alpha", status, today: "2026-03-10" })
    ).resolves.toMatchObject(dates);
    expect((await collection.list({})).games[0]).toMatchObject(dates);
  });

  /** A Backlog Game with no dates, and a way to change it on a given day. */
  async function backlogGame() {
    const collection = collectionFor(newUserId());
    const game = await collection.add({ igdbId: 1, title: "Alpha", status: "backlog", today: "2026-03-01" });
    return { collection, update: (changes: GameChanges) => collection.update(String(game._id), changes) };
  }

  it("follows a Game from Backlog to Playing to Complete and back", async () => {
    const { update } = await backlogGame();

    await expect(update({ status: "playing", today: "2026-03-10" })).resolves.toMatchObject({
      startedOn: "2026-03-10",
      finishedOn: null,
    });
    await expect(update({ status: "complete", today: "2026-03-20" })).resolves.toMatchObject({
      startedOn: "2026-03-10",
      finishedOn: "2026-03-20",
    });
    // Playing again keeps the first Started, and leaving Complete clears Finished.
    await expect(update({ status: "playing", today: "2026-04-01" })).resolves.toMatchObject({
      startedOn: "2026-03-10",
      finishedOn: null,
    });
  });

  it("changes no date when the Status sent is the one the Game already has", async () => {
    const collection = collectionFor(newUserId());
    const game = await collection.add({ igdbId: 1, title: "Alpha", status: "complete", today: "2026-03-01" });

    await expect(
      collection.update(String(game._id), { status: "complete", rating: 9, today: "2026-03-10" })
    ).resolves.toMatchObject(empty);
  });

  it("keeps empty dates on a Game saved before they existed", async () => {
    const userId = newUserId();
    await addGameSavedBeforeStatus(userId, 1, "Legacy", { status: "playing" });
    const collection = collectionFor(userId);
    const [game] = (await collection.list({})).games;

    expect(game).toMatchObject(empty);
    await expect(collection.update(String(game._id), { rating: 5, today: "2026-03-10" })).resolves.toMatchObject(empty);
  });

  it("saves the dates it is given over the ones a Status change would set", async () => {
    const { update } = await backlogGame();

    await expect(
      update({ status: "complete", startedOn: "2025-12-24", finishedOn: "2026-01-02", today: "2026-03-10" })
    ).resolves.toMatchObject({ startedOn: "2025-12-24", finishedOn: "2026-01-02" });
    await expect(
      update({ status: "playing", startedOn: null, finishedOn: null, today: "2026-03-10" })
    ).resolves.toMatchObject(empty);
  });

  it.each(["2026-02-30", "2026-13-01", "10/03/2026", "2026-03-10T00:00:00Z", "", 20260310, { $gt: "" }])(
    "rejects %j as a date, with a clear message",
    async (value) => {
      const { collection, update } = await backlogGame();

      await expect(update({ startedOn: value })).rejects.toMatchObject({
        code: "invalid",
        message: "Started must be a valid date",
      });
      await expect(update({ finishedOn: value })).rejects.toMatchObject({
        code: "invalid",
        message: "Finished must be a valid date",
      });
      await expect(update({ status: "playing", today: value })).rejects.toMatchObject({
        code: "invalid",
        message: "Today must be a valid date",
      });
      expect((await collection.list({})).games[0]).toMatchObject({ status: "backlog", ...empty });
    }
  );

  it("rejects a Finished date before Started, whichever of the two is sent", async () => {
    const { update } = await backlogGame();
    const outOfOrder = { code: "invalid", message: "Finished can't be before Started" };

    await expect(update({ startedOn: "2026-03-10", finishedOn: "2026-03-09" })).rejects.toMatchObject(outOfOrder);
    await update({ startedOn: "2026-03-10", finishedOn: "2026-03-10" });
    await expect(update({ finishedOn: "2026-03-09" })).rejects.toMatchObject(outOfOrder);
    await expect(update({ startedOn: "2026-03-11" })).rejects.toMatchObject(outOfOrder);
  });

  it("keeps the dates in step with Status when changes arrive together", async () => {
    const { update } = await backlogGame();

    await Promise.all(
      ["playing", "complete", "dropped", "complete", "playing"].map((status) => update({ status, today: "2026-03-10" }))
    );
    const game = await update({});

    expect(game.startedOn).toBe("2026-03-10");
    expect(game.finishedOn).toBe(game.status === "complete" ? "2026-03-10" : null);
  });
});

describe("Genres and Platform", () => {
  const PUZZLE = { id: 9, name: "Puzzle" };
  const PC = { id: 6, name: "PC (Microsoft Windows)" };
  const SWITCH = { id: 130, name: "Nintendo Switch" };

  async function added(lists: { genres?: unknown; platforms?: unknown }) {
    const collection = collectionFor(newUserId());
    const game = await collection.add({ igdbId: 1, title: "Alpha", status: "backlog", ...lists });
    return {
      saved: async () => (await collection.list({})).games[0],
      update: (changes: GameChanges) => collection.update(String(game._id), changes),
    };
  }

  it("keeps the title's Genres and available platforms", async () => {
    const { saved } = await added({ genres: [PUZZLE], platforms: [PC, SWITCH] });

    const game = await saved();
    expect(game.genres).toEqual([PUZZLE]);
    expect(game.availablePlatforms).toEqual([PC, SWITCH]);
  });

  it.each([
    ["none", [], null],
    ["one", [SWITCH], 130],
    ["several", [PC, SWITCH], null],
  ])("fills in Platform only when it is the sole one available: %s", async (_, platforms, platformId) => {
    const { saved } = await added({ platforms });

    expect((await saved()).platformId).toBe(platformId);
  });

  it.each([
    { list: null },
    { list: "Puzzle" },
    { list: { id: 9, name: "Puzzle" } },
    { list: ["Puzzle"] },
    { list: [null] },
    { list: [{ id: 9 }] },
    { list: [{ name: "Puzzle" }] },
    { list: [{ id: "9", name: "Puzzle" }] },
    { list: [{ id: 0, name: "Puzzle" }] },
    { list: [{ id: 9, name: " " }] },
  ])("rejects a malformed list of Genres or platforms, with a clear message: %j", async ({ list }) => {
    await expect(added({ genres: list })).rejects.toMatchObject({
      code: "invalid",
      message: "Genres must be a list of Catalog ids and names",
    });
    await expect(added({ platforms: list })).rejects.toMatchObject({
      code: "invalid",
      message: "Available platforms must be a list of Catalog ids and names",
    });
  });

  it("sets and clears Platform, and leaves it alone when it isn't sent", async () => {
    const { saved, update } = await added({ platforms: [PC, SWITCH] });

    await expect(update({ platformId: 130 })).resolves.toMatchObject({ platformId: 130 });
    await update({ rating: 7 });
    expect((await saved()).platformId).toBe(130);
    await expect(update({ platformId: null })).resolves.toMatchObject({ platformId: null });
    expect((await saved()).platformId).toBeNull();
  });

  it.each([167, "130", { $gt: 0 }, 0])("rejects %j as a Platform that isn't available for the Game", async (platformId) => {
    const { saved, update } = await added({ platforms: [PC, SWITCH] });

    await expect(update({ platformId, rating: 7 })).rejects.toMatchObject({
      code: "invalid",
      message: "Platform must be one this game is available on",
    });
    expect(await saved()).toMatchObject({ platformId: null, rating: null });
  });

  it("loads and edits a Game saved before they existed", async () => {
    const userId = newUserId();
    await addGameSavedBeforeStatus(userId, 1, "Legacy", { status: "playing" });
    const collection = collectionFor(userId);
    const [game] = (await collection.list({})).games;
    const empty = { genres: [], availablePlatforms: [], platformId: null };

    expect(game).toMatchObject(empty);
    await expect(collection.update(String(game._id), { rating: 5, platformId: null })).resolves.toMatchObject({
      ...empty,
      rating: 5,
    });
    await expect(collection.update(String(game._id), { platformId: 6 })).rejects.toMatchObject({ code: "invalid" });
  });
});

describe("filtering by Platform and Genre", () => {
  const PC = { id: 6, name: "PC (Microsoft Windows)" };
  const SWITCH = { id: 130, name: "Nintendo Switch" };
  const PUZZLE = { id: 9, name: "Puzzle" };
  const ADVENTURE = { id: 31, name: "Adventure" };

  /** Alpha and Beta are played on Switch, Gamma on PC. Delta could be played on either, but has no Platform. */
  async function filled() {
    const collection = collectionFor(newUserId());
    const add = (igdbId: number, title: string, status: string, genres: object[], platforms: object[]) =>
      collection.add({ igdbId, title, status, genres, platforms });
    await add(1, "Alpha", "backlog", [PUZZLE, ADVENTURE], [SWITCH]);
    await add(2, "Beta", "complete", [ADVENTURE], [SWITCH]);
    await add(3, "Gamma", "backlog", [ADVENTURE], [PC]);
    await add(4, "Delta", "backlog", [PUZZLE], [PC, SWITCH]);
    return collection;
  }

  it.each([
    ["Platform, the one chosen and not every available one", { platform: "130" }, ["Alpha", "Beta"]],
    ["Genre, any of a Game's Genres", { genre: "31" }, ["Alpha", "Beta", "Gamma"]],
    ["both", { platform: "130", genre: "9" }, ["Alpha"]],
    ["both, with Status", { platform: "130", genre: "31", status: "complete" }, ["Beta"]],
    ["both, with search", { platform: "130", genre: "31", search: "alp" }, ["Alpha"]],
    ["a Platform no Game has", { platform: "167" }, []],
  ])("matches %s", async (_, query, titles) => {
    const { games, total } = await (await filled()).list({ sort: "title", order: "asc", ...query });

    expect(games.map((game) => game.title)).toEqual(titles);
    expect(total).toBe(titles.length);
  });

  it("sorts what it filters", async () => {
    const { games } = await (await filled()).list({ sort: "title", order: "desc", genre: "31" });

    expect(games.map((game) => game.title)).toEqual(["Gamma", "Beta", "Alpha"]);
  });

  it.each(["", "null", "switch", "-1", "1.5", { $gt: "0" }, undefined])("ignores %j", async (value) => {
    const { total } = await (await filled()).list({ platform: value, genre: value });

    expect(total).toBe(4);
  });

  it("offers the Platforms chosen and the Genres in this Collection, once each, by name", async () => {
    const collection = await filled();
    await (await filled()).add({ igdbId: 5, title: "Theirs", status: "backlog", platforms: [{ id: 167, name: "PlayStation 5" }] });

    expect(await collection.filterChoices()).toEqual({ platforms: [SWITCH, PC], genres: [ADVENTURE, PUZZLE] });
  });

  it("follows edits and removals", async () => {
    const collection = await filled();
    const { games } = await collection.list({ sort: "title", order: "asc" });
    const [alpha, , delta, gamma] = games.map((game) => String(game._id));

    await collection.remove(alpha);
    await collection.remove(delta);
    await collection.update(gamma, { platformId: null });

    expect(await collection.filterChoices()).toEqual({ platforms: [SWITCH], genres: [ADVENTURE] });
  });

  it("offers nothing for Games saved before Genres and Platform existed", async () => {
    const userId = newUserId();
    await addGameSavedBeforeStatus(userId, 1, "Legacy");

    expect(await collectionFor(userId).filterChoices()).toEqual({ platforms: [], genres: [] });
  });
});

describe("yearInReview", () => {
  interface FinishedGame {
    title: string;
    status?: string;
    rating?: number;
    startedOn?: string;
    finishedOn?: string;
  }

  async function reviewOf(games: FinishedGame[], userId = newUserId()) {
    const collection = collectionFor(userId);
    for (const [i, { title, status = "complete", ...changes }] of games.entries()) {
      const game = await collection.add({ igdbId: i + 1, title, status });
      await collection.update(String(game._id), changes);
    }
    return collection.yearInReview();
  }

  it("has no years for an empty Collection", async () => {
    expect(await reviewOf([])).toEqual({ years: [], undatedCount: 0 });
  });

  it("sums up each year with a finished Game, newest first, by the text of the Finished date", async () => {
    const review = await reviewOf([
      { title: "New Year's Day", finishedOn: "2025-01-01" },
      { title: "New Year's Eve", finishedOn: "2025-12-31" },
      { title: "Also December", finishedOn: "2025-12-01" },
      { title: "Long ago", finishedOn: "2019-06-15" },
    ]);
    expect(review.years).toEqual([
      { year: "2025", total: 3, byMonth: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2], topRated: [], averageDays: null, fastest: null, slowest: null },
      { year: "2019", total: 1, byMonth: [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0], topRated: [], averageDays: null, fastest: null, slowest: null },
    ]);
  });

  it("shows up to five highest-rated Games, ties by title, leaving out Not rated but not a Rating of 0", async () => {
    const finishedOn = "2025-03-01";
    const review = await reviewOf([
      { title: "Zulu", rating: 9, finishedOn },
      { title: "Alpha", rating: 9, finishedOn },
      { title: "Six", rating: 6, finishedOn },
      { title: "Ten", rating: 10, finishedOn },
      { title: "Five", rating: 5, finishedOn },
      { title: "Seven", rating: 7, finishedOn },
      { title: "Unrated", finishedOn },
      { title: "Worst", rating: 0, finishedOn: "2024-03-01" },
      { title: "Unrated too", finishedOn: "2024-03-01" },
    ]);
    expect(review.years.map((year) => year.topRated)).toEqual([
      [
        { title: "Ten", rating: 10 },
        { title: "Alpha", rating: 9 },
        { title: "Zulu", rating: 9 },
        { title: "Seven", rating: 7 },
        { title: "Six", rating: 6 },
      ],
      [{ title: "Worst", rating: 0 }],
    ]);
  });

  it("averages the days from Started to Finished over Games with both dates", async () => {
    const review = await reviewOf([
      { title: "Same day", startedOn: "2025-03-30", finishedOn: "2025-03-30" },
      { title: "Across New Year", startedOn: "2024-12-30", finishedOn: "2025-01-02" },
      { title: "No Started", finishedOn: "2025-05-01" },
      { title: "One sitting", startedOn: "2024-02-01", finishedOn: "2024-02-01" },
      { title: "Unknown", finishedOn: "2023-02-01" },
    ]);
    expect(review.years.map(({ year, averageDays }) => [year, averageDays])).toEqual([
      ["2025", 1.5],
      ["2024", 0],
      ["2023", null],
    ]);
  });

  it("names the fastest and slowest Game of each year, out of Complete Games with both dates", async () => {
    const review = await reviewOf([
      { title: "Middle", startedOn: "2025-01-01", finishedOn: "2025-01-11" },
      { title: "Slowest", startedOn: "2024-12-01", finishedOn: "2025-02-01" },
      { title: "Fastest", startedOn: "2025-03-30", finishedOn: "2025-03-30" },
      { title: "No Started", rating: 10, finishedOn: "2025-05-01" },
      { title: "No Finished", startedOn: "2020-01-01" },
      { title: "Gave up", status: "dropped", startedOn: "2020-01-01", finishedOn: "2025-04-01" },
      { title: "Only one", startedOn: "2024-02-01", finishedOn: "2024-02-02" },
      { title: "Undated start", finishedOn: "2024-02-02" },
      { title: "Unknown", finishedOn: "2023-02-01" },
    ]);
    expect(review.years.map(({ year, fastest, slowest }) => [year, fastest, slowest])).toEqual([
      ["2025", { igdbId: 3, title: "Fastest", days: 0 }, { igdbId: 2, title: "Slowest", days: 62 }],
      ["2024", { igdbId: 7, title: "Only one", days: 1 }, null],
      ["2023", null, null],
    ]);
  });

  it("names two different Games when they took as long", async () => {
    const dates = { startedOn: "2025-01-01", finishedOn: "2025-01-03" };
    const { years } = await reviewOf([{ title: "Alpha", ...dates }, { title: "Bravo", ...dates }]);
    expect([years[0].fastest?.title, years[0].slowest?.title]).toEqual(["Alpha", "Bravo"]);
  });

  it("counts only Complete Games, and says how many of those have no Finished date", async () => {
    const userId = newUserId();
    await addGameSavedBeforeStatus(userId, 99, "Legacy", { status: "complete" });
    const review = await reviewOf(
      [
        { title: "Done", finishedOn: "2025-04-01" },
        { title: "Undated" },
        { title: "Gave up", status: "dropped", rating: 10, startedOn: "2025-01-01", finishedOn: "2025-04-01" },
        { title: "Gave up earlier", status: "dropped", finishedOn: "2020-04-01" },
        { title: "Again", status: "playing", finishedOn: "2021-04-01" },
        { title: "Planned", status: "backlog" },
      ],
      userId
    );
    expect(review.undatedCount).toBe(2);
    expect(review.years).toEqual([
      { year: "2025", total: 1, byMonth: [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0], topRated: [], averageDays: null, fastest: null, slowest: null },
    ]);
  });

  it("never includes another user's Games", async () => {
    await reviewOf([{ title: "Alpha", finishedOn: "2025-04-01" }, { title: "Undated" }]);
    expect(await collectionFor(newUserId()).yearInReview()).toEqual({ years: [], undatedCount: 0 });
  });
});

/** Adds Backlog Games in this order, all at the same moment unless given a day in January 2026. */
async function backlogOf(titles: string[], days: number[] = []) {
  const userId = newUserId();
  for (const [i, title] of titles.entries()) {
    const game = await addGame(userId, i + 1, title, "backlog");
    const addedAt = new Date(Date.UTC(2026, 0, days[i] ?? 1));
    await GameModel.collection.updateOne({ _id: game._id as mongoose.Types.ObjectId }, { $set: { addedAt } });
  }
  return { userId, collection: collectionFor(userId) };
}

describe("Stats of the Games waiting longest", () => {
  const titlesIn = async (collection: ReturnType<typeof collectionFor>, exclude?: unknown) =>
    (await collection.stats({ exclude })).waitingLongest.map(({ title }) => title);

  it("shows the three added the longest ago, earliest first", async () => {
    const { collection } = await backlogOf(["Newest", "Oldest", "Middle", "Later"], [20, 3, 11, 15]);
    expect(await titlesIn(collection)).toEqual(["Oldest", "Middle", "Later"]);
    expect((await collection.stats()).waitingLongest[0]).toEqual({
      igdbId: 2,
      title: "Oldest",
      coverUrl: null,
      addedAt: "2026-01-03T00:00:00.000Z",
    });
  });

  it("keeps Suggest a Game's order when they were added at the same moment", async () => {
    const { collection } = await backlogOf(["First", "Second", "Third", "Fourth"]);
    expect(await titlesIn(collection)).toEqual(["First", "Second", "Third"]);
  });

  it("fills the place of an excluded Game with the next one, and ignores what isn't an id", async () => {
    const { collection } = await backlogOf(["Removed", "Second", "Third", "Fourth"]);
    const removed = (await collection.suggest({ mode: "longest" })).game!;
    expect(await titlesIn(collection, `${removed._id},not-an-id`)).toEqual(["Second", "Third", "Fourth"]);
    expect(await titlesIn(collection, { $ne: "" })).toEqual(["Removed", "Second", "Third"]);
  });

  it("shows fewer than three, and only the user's own Backlog Games", async () => {
    await backlogOf(["Someone else's"]);
    const { userId, collection } = await backlogOf([]);
    await addGame(userId, 1, "Playing", "playing");
    expect(await titlesIn(collection)).toEqual([]);
    await addGame(userId, 2, "Planned", "backlog");
    expect(await titlesIn(collection)).toEqual(["Planned"]);
  });

  it("has no date for a Game saved without one", async () => {
    const userId = newUserId();
    await addGameSavedBeforeStatus(userId, 1, "Undated", { status: "backlog", addedAt: null });
    expect((await collectionFor(userId).stats()).waitingLongest).toMatchObject([{ title: "Undated", addedAt: null }]);
  });
});

describe("suggesting what to play next", () => {

  /** Titles met by asking for another `times` times, starting from the first suggestion. */
  async function walk(collection: ReturnType<typeof collectionFor>, mode: string, times: number) {
    const titles: unknown[] = [];
    let after: string | undefined;
    for (let i = 0; i <= times; i++) {
      const { game } = await collection.suggest({ mode, after });
      titles.push(game!.title);
      after = String(game!._id);
    }
    return titles;
  }

  it("goes from the earliest added to the latest, then wraps round", async () => {
    const { collection } = await backlogOf(["Newest", "Oldest", "Middle"], [20, 3, 11]);
    expect(await walk(collection, "longest", 3)).toEqual(["Oldest", "Middle", "Newest", "Oldest"]);
  });

  it("visits every Game once when they were added at the same moment, past the first page", async () => {
    const titles = Array.from({ length: 15 }, (_, i) => `Game ${i + 1}`);
    const { collection } = await backlogOf(titles);
    expect(await walk(collection, "longest", 15)).toEqual([...titles, "Game 1"]);
  });

  it("picks at random from the whole Backlog, never the Game just shown", async () => {
    const titles = Array.from({ length: 15 }, (_, i) => `Game ${i + 1}`);
    const { collection } = await backlogOf(titles);
    const shown = await walk(collection, "random", 300);
    expect(shown.filter((title, i) => title === shown[i - 1])).toEqual([]);
    expect(new Set(shown)).toEqual(new Set(titles));
  });

  it.each(["random", "longest"])("shows the only Game again and offers no other: %s", async (mode) => {
    const { collection } = await backlogOf(["Only"]);
    const first = await collection.suggest({ mode });
    expect(first).toMatchObject({ game: { title: "Only", status: "backlog" }, hasAnother: false });
    expect(await collection.suggest({ mode, after: String(first.game!._id) })).toEqual(first);
  });

  it.each(["random", "longest"])("leaves out excluded Games, as if they weren't there: %s", async (mode) => {
    const { collection } = await backlogOf(["Removed", "Kept"]);
    const removed = (await collection.suggest({ mode: "longest" })).game!;
    const exclude = `${removed._id},not-an-id`;
    expect(await collection.suggest({ mode, exclude })).toMatchObject({ game: { title: "Kept" }, hasAnother: false });
  });

  it.each(["random", "longest"])("suggests only the user's own Backlog Games: %s", async (mode) => {
    await backlogOf(["Someone else's"]);
    const { userId, collection } = await backlogOf([]);
    await addGame(userId, 1, "Playing", "playing");
    await addGame(userId, 2, "Complete", "complete");
    await addGame(userId, 3, "Dropped", "dropped");
    expect(await collection.suggest({ mode })).toEqual({ game: null, hasAnother: false });
    await addGame(userId, 4, "Planned", "backlog");
    expect(await collection.suggest({ mode })).toMatchObject({ game: { title: "Planned" }, hasAnother: false });
  });

  it("suggests at random when the query makes no sense", async () => {
    const { collection } = await backlogOf(["Only"]);
    const suggestion = await collection.suggest({ mode: "best", after: ["x"], exclude: { $ne: "" } });
    expect(suggestion.game?.title).toBe("Only");
  });
});

describe("reading every Game", () => {
  it("gives the whole Collection, oldest added first, past the largest page", async () => {
    const userId = newUserId();
    await GameModel.insertMany(
      Array.from({ length: 100 }, (_, i) => ({
        userId,
        igdbId: i + 1,
        title: `Game ${i + 1}`,
        // Stored newest first, so the order can't come from the order of saving.
        addedAt: new Date(Date.UTC(2026, 0, 100 - i)),
      }))
    );

    const games = await collectionFor(userId).everyGame();

    expect(games).toHaveLength(100);
    expect(games[0].title).toBe("Game 100");
    expect(games[99].title).toBe("Game 1");
  });

  it("never includes another user's Games, and is empty for an empty Collection", async () => {
    const userId = newUserId();
    await addGame(userId, 1, "Mine", "playing");
    await addGame(newUserId(), 2, "Theirs", "playing");

    expect((await collectionFor(userId).everyGame()).map((game) => game.title)).toEqual(["Mine"]);
    expect(await collectionFor(newUserId()).everyGame()).toEqual([]);
  });
});

describe("importing Games", () => {
  const PC = { id: 6, name: "PC" };
  const SWITCH = { id: 130, name: "Nintendo Switch" };
  const title = (igdbId: number, platforms = [PC, SWITCH]) => ({
    igdbId,
    title: `Title ${igdbId}`,
    coverUrl: null,
    releaseYear: 2020,
    genres: [{ id: 31, name: "Adventure" }],
    platforms,
  });

  it("saves every value as given, with the title and tags from the Catalog", async () => {
    const collection = collectionFor(newUserId());

    const results = await collection.importGames(
      [
        {
          igdbId: 1,
          title: "Not from the Catalog",
          status: "complete",
          rating: 0,
          notes: " =a, \"b\"\r\n日本 ",
          startedOn: "2025-01-02",
          finishedOn: "2025-02-03",
          platformId: 130,
          addedAt: "2024-05-06T07:08:09.010Z",
        },
      ],
      [title(1)]
    );

    expect(results).toEqual([{ igdbId: 1, outcome: "added" }]);
    expect(await collection.everyGame()).toMatchObject([
      {
        igdbId: 1,
        title: "Title 1",
        releaseYear: 2020,
        genres: [{ id: 31, name: "Adventure" }],
        availablePlatforms: [PC, SWITCH],
        status: "complete",
        rating: 0,
        notes: " =a, \"b\"\r\n日本 ",
        startedOn: "2025-01-02",
        finishedOn: "2025-02-03",
        platformId: 130,
        addedAt: new Date("2024-05-06T07:08:09.010Z"),
      },
    ]);
  });

  it("never fills in dates from Status, and sets only a Platform left unsaid with one to choose", async () => {
    const collection = collectionFor(newUserId());

    await collection.importGames(
      [
        { igdbId: 1, status: "playing" },
        { igdbId: 2, status: "complete", platformId: null },
      ],
      [title(1, [PC]), title(2, [PC])]
    );

    expect(await collection.everyGame()).toMatchObject([
      { igdbId: 1, startedOn: null, finishedOn: null, rating: null, notes: "", platformId: 6 },
      { igdbId: 2, startedOn: null, finishedOn: null, platformId: null },
    ]);
  });

  it("skips a Game already in the Collection, leaving it exactly as it was, and a second one in the same import", async () => {
    const userId = newUserId();
    const collection = collectionFor(userId);
    await addGame(userId, 1, "Mine", "dropped", { rating: 3, notes: "keep" });
    const before = await collection.everyGame();

    const results = await collection.importGames(
      [
        { igdbId: 1, status: "playing", rating: 9 },
        { igdbId: 2, status: "backlog", notes: "first" },
        { igdbId: 2, status: "backlog", notes: "second" },
      ],
      [title(1), title(2)]
    );

    expect(results.map(({ outcome }) => outcome)).toEqual(["skipped", "added", "skipped"]);
    const after = await collection.everyGame();
    expect(after[0]).toEqual(before[0]);
    expect(after.map(({ notes }) => notes)).toEqual(["keep", "first"]);
  });

  it("adds to this user's Collection only", async () => {
    const other = collectionFor(newUserId());
    await other.importGames([{ igdbId: 1, status: "backlog" }], [title(1)]);

    const mine = collectionFor(newUserId());
    expect(await mine.importGames([{ igdbId: 1, status: "backlog" }], [title(1)])).toEqual([
      { igdbId: 1, outcome: "added" },
    ]);
  });

  it.each([
    [{ status: "finished" }, "Status must be Playing, Complete, Backlog or Dropped"],
    [{ status: undefined }, "Status must be Playing, Complete, Backlog or Dropped"],
    [{ rating: 11 }, "Rating must be a whole number from 0 to 10, or Not rated"],
    [{ rating: "7" }, "Rating must be a whole number from 0 to 10, or Not rated"],
    [{ notes: "x".repeat(501) }, "Notes cannot exceed 500 characters"],
    [{ notes: { $gt: "" } }, "Notes must be text"],
    [{ startedOn: "2025-02-30" }, "Started must be a valid date"],
    [{ finishedOn: 5 }, "Finished must be a valid date"],
    [{ startedOn: "2025-02-02", finishedOn: "2025-02-01" }, "Finished can't be before Started"],
    [{ platformId: 999 }, "Platform must be one this game is available on"],
    [{ addedAt: "yesterday" }, "Date added must be a valid date and time"],
    [{ igdbId: 404 }, "This title isn't in the Catalog"],
    [{ igdbId: { $gt: 0 } }, "This title isn't in the Catalog"],
  ])("refuses %j without stopping the rest", async (bad, error) => {
    const collection = collectionFor(newUserId());

    const results = await collection.importGames(
      [{ igdbId: 1, status: "backlog", ...bad }, null, { igdbId: 2, status: "backlog" }],
      [title(1), title(2)]
    );

    expect(results[0]).toMatchObject({ outcome: "failed", error });
    expect(results[1].outcome).toBe("failed");
    expect(results[2]).toEqual({ igdbId: 2, outcome: "added" });
    expect((await collection.everyGame()).map(({ igdbId }) => igdbId)).toEqual([2]);
  });
});
