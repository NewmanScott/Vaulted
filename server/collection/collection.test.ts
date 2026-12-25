import mongoose from "mongoose";
import { describe, expect, it } from "vitest";
import { collectionFor } from "./collection.ts";
import { useTestDatabase } from "./testDatabase.ts";

useTestDatabase();

function newUserId(): string {
  return new mongoose.Types.ObjectId().toString();
}

describe("stats", () => {
  it("reports an empty Collection", async () => {
    const stats = await collectionFor(newUserId()).stats();

    expect(stats).toEqual({
      totalGames: 0,
      byStatus: { playing: 0, complete: 0, backlog: 0, dropped: 0 },
      ratedCount: 0,
      unratedCount: 0,
      averageRating: null,
      topRated: null,
      bottomRated: null,
      withNotesCount: 0,
    });
  });
});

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

describe("stats (characterisation)", () => {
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
      topRated: { title: "Alpha", rating: 8 },
      bottomRated: { title: "Bravo", rating: 5 },
      withNotesCount: 1,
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
      topRated: { title: "Yankee", rating: 8 },
      bottomRated: { title: "Xray", rating: 7 },
      withNotesCount: 0,
    });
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
    for (let i = 1; i <= 12; i++) {
      await addGame(userId, i, `Game ${String(i).padStart(2, "0")}`, "playing");
    }

    const page2 = await collectionFor(userId).list({ page: "2", limit: "10", sort: "title", order: "asc" });

    expect(page2.total).toBe(12);
    expect(page2.pages).toBe(2);
    expect(page2.currentPage).toBe(2);
    expect(page2.games.map((game) => game.title)).toEqual(["Game 11", "Game 12"]);
  });

  it("filters by Status", async () => {
    const userId = newUserId();
    await addGame(userId, 1, "Alpha", "playing");
    await addGame(userId, 2, "Bravo", "complete");

    const result = await collectionFor(userId).list({ status: "complete" });

    expect(result.games.map((game) => game.title)).toEqual(["Bravo"]);
  });
});

describe("add, update and remove", () => {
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
    expect((rejected as PromiseRejectedResult).reason).toMatchObject({ code: "duplicate" });
  });

  it("rejects a Game without a Catalog id, title or valid Status", async () => {
    const collection = collectionFor(newUserId());

    await expect(collection.add({ title: "No id", status: "playing" })).rejects.toMatchObject({ code: "invalid" });
    await expect(collection.add({ igdbId: 1, status: "playing" })).rejects.toMatchObject({ code: "invalid" });
    await expect(collection.add({ igdbId: 1, title: "Alpha" })).rejects.toMatchObject({ code: "invalid" });
  });

  it("rejects invalid Rating, Notes and Status changes", async () => {
    const userId = newUserId();
    const game = await addGame(userId, 1, "Alpha", "playing");
    const collection = collectionFor(userId);
    const id = String(game._id);

    await expect(collection.update(id, { rating: 11 })).rejects.toMatchObject({ code: "invalid" });
    await expect(collection.update(id, { notes: "x".repeat(501) })).rejects.toMatchObject({ code: "invalid" });
    await expect(collection.update(id, { status: "finished" })).rejects.toMatchObject({ code: "invalid" });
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
