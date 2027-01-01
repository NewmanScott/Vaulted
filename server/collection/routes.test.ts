import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MAX_CATALOG_LOOKUP, type Recommendations } from "../../src/types.ts";
import { createApp } from "../app.ts";
import { User } from "../auth/userModel.ts";
import type { Catalog } from "../catalog/catalog.ts";
import { CATALOG_FIXTURES, createFakeCatalog } from "../catalog/fakeCatalog.ts";
import { signSession } from "../http.ts";
import { useTestDatabase } from "../testDatabase.ts";

useTestDatabase();

const titles = Array.from({ length: MAX_CATALOG_LOOKUP }, (_, i) => ({
  igdbId: i + 1,
  title: `Title ${i + 1}`,
  coverUrl: null,
  releaseYear: null,
  genres: [],
  platforms: [],
}));

let server: Server;
beforeAll(async () => {
  const app = createApp({ catalog: createFakeCatalog([...titles, ...CATALOG_FIXTURES]) });
  await new Promise<void>((resolve) => (server = app.listen(0, resolve)));
});
afterAll(() => {
  server.close();
});

const users = ["ada", "grace"].map((username) => ({
  _id: new mongoose.Types.ObjectId(),
  username,
  passwordHash: "unused",
}));
const [token, otherToken] = users.map(signSession);
beforeEach(async () => {
  await User.create(users);
});

function post(path: string, body: unknown, headers: Record<string, string> = { Authorization: `Bearer ${token}` }) {
  return fetch(`http://localhost:${(server.address() as AddressInfo).port}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

function get(path: string, headers: Record<string, string> = { Authorization: `Bearer ${token}` }, to = server) {
  return fetch(`http://localhost:${(to.address() as AddressInfo).port}${path}`, { headers });
}

/** Asks a server of its own, with this Catalog. */
async function getFrom(catalog: Catalog, path: string) {
  const own = await new Promise<Server>((resolve) => {
    const listening = createApp({ catalog }).listen(0, () => resolve(listening));
  });
  try {
    return await get(path, undefined, own);
  } finally {
    own.close();
  }
}

describe("GET /api/igdb/titles/:igdbId", () => {
  it("answers the title with its release date, developers and publishers", async () => {
    const response = await get("/api/igdb/titles/1001");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      igdbId: 1001,
      title: "Playwright Test Game",
      releaseDate: "2024-03-01",
      developers: ["Test Studio", "Test Publisher"],
      publishers: ["Test Publisher"],
    });
  });

  it("gives a summary, developers, screenshots and a release date that a Game added with them doesn't keep", async () => {
    const title = await (await get("/api/igdb/titles/1012")).json();
    expect(title).toMatchObject({
      summary: "A short puzzle about opening windows.",
      developers: ["Window Works"],
      screenshots: [expect.any(String)],
      releaseDate: "2024-Q2",
    });

    const added = await post("/api/games", { ...title, status: "backlog" });
    expect(added.status).toBe(201);
    const stored = await (await get("/api/games/title/1012")).json();
    for (const game of [await added.json(), stored]) {
      expect(game).toMatchObject({ releaseYear: 2024 });
      for (const key of ["summary", "developers", "screenshots", "releaseDate"]) expect(game).not.toHaveProperty(key);
    }
  });

  it.each(["999999", "0", "abc", "1.5", "1);"])("answers 404 for %s, which is no title", async (id) => {
    const response = await get(`/api/igdb/titles/${encodeURIComponent(id)}`);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "The Catalog has no such title." });
  });

  it("says so when the Catalog can't be reached", async () => {
    const down = createFakeCatalog();
    down.details = () => Promise.reject(new Error("connect ETIMEDOUT"));
    const response = await getFrom(down, "/api/igdb/titles/1001");
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "The Catalog isn't answering right now. Try again in a moment." });
  });

  it("needs a session", async () => {
    expect((await get("/api/igdb/titles/1001", {})).status).toBe(401);
  });
});

describe("GET /api/igdb/titles/:igdbId/similar", () => {
  const similar = (igdbId: number, catalogRating?: number, similarTo = [1]) => ({
    igdbId,
    title: `Title ${igdbId}`,
    coverUrl: null,
    releaseYear: 2020,
    genres: [],
    platforms: [],
    catalogRating,
    similarTo,
  });

  it("answers up to six similar titles, best rated first and unrated ones last, without the title itself or any rating", async () => {
    const catalog = createFakeCatalog([
      similar(1, 99),
      similar(9),
      similar(2),
      similar(3, 0),
      similar(4, 71.5),
      { ...similar(5, 90), coverUrl: "https://covers.test/5.jpg" },
      similar(6, 71.4),
      similar(7, 80),
      similar(8, 95, [2]),
    ]);

    const response = await getFrom(catalog, "/api/igdb/titles/1/similar");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(
      [5, 7, 4, 6, 3, 2].map((igdbId) => ({ igdbId, title: `Title ${igdbId}`, coverUrl: igdbId === 5 ? "https://covers.test/5.jpg" : null }))
    );
  });

  it("answers the same whatever is in the player's Collection, and an empty list when there are none", async () => {
    const before = await (await get("/api/igdb/titles/1001/similar")).json();
    expect(before.map(({ title }: { title: string }) => title)).toEqual(["Thin Crowd", "Ember Trail"]);
    await post("/api/games/import", { games: [{ igdbId: 2001, status: "complete", rating: 10 }] });
    expect(await (await get("/api/igdb/titles/1001/similar")).json()).toEqual(before);

    expect(await (await get("/api/igdb/titles/1002/similar")).json()).toEqual([]);
  });

  it.each(["0", "abc", "1.5", "1);"])("answers 404 for %s, which can't be a title", async (id) => {
    const response = await get(`/api/igdb/titles/${encodeURIComponent(id)}/similar`);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "The Catalog has no such title." });
  });

  it("says so when the Catalog can't be reached", async () => {
    const down = createFakeCatalog();
    down.similarTo = () => Promise.reject(new Error("connect ETIMEDOUT"));
    expect((await getFrom(down, "/api/igdb/titles/1001/similar")).status).toBe(502);
  });

  it("needs a session", async () => {
    expect((await get("/api/igdb/titles/1001/similar", {})).status).toBe(401);
  });
});

describe("GET /api/games/title/:igdbId", () => {
  it("answers the player's own Game for a title, or null", async () => {
    await post("/api/games/import", { games: [{ igdbId: 1, status: "backlog", rating: 8 }] });

    expect(await (await get("/api/games/title/1")).json()).toMatchObject({ igdbId: 1, status: "backlog", rating: 8 });
    expect(await (await get("/api/games/title/2")).json()).toBeNull();
    expect(await (await get("/api/games/title/abc")).json()).toBeNull();
    expect(await (await get("/api/games/title/1", { Authorization: `Bearer ${otherToken}` })).json()).toBeNull();
  });

  it("needs a session", async () => {
    expect((await get("/api/games/title/1", {})).status).toBe(401);
  });
});

describe("GET /api/games/title/:igdbId/totals", () => {
  const totals = async (id: string | number) => (await get(`/api/games/title/${id}/totals`)).json();
  const none = { playing: 0, complete: 0, backlog: 0, dropped: 0 };

  it("answers totals across players and nothing else, including a change just made", async () => {
    const added = { igdbId: 1, notes: "Secret", startedOn: "2026-01-02" };
    await post("/api/games/import", { games: [{ ...added, status: "backlog", rating: 8 }] });
    await post(
      "/api/games/import",
      { games: [{ ...added, status: "playing", rating: 6 }] },
      { Authorization: `Bearer ${otherToken}` }
    );

    // The whole answer: two Ratings are too few to send their average.
    expect(await totals(1)).toEqual({
      playerCount: 2,
      byStatus: { ...none, backlog: 1, playing: 1 },
      ratedCount: 2,
      averageRating: null,
    });

    const { _id } = await (await get("/api/games/title/1")).json();
    await fetch(`http://localhost:${(server.address() as AddressInfo).port}/api/games/${_id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: "complete", rating: null }),
    });
    expect(await totals(1)).toMatchObject({ byStatus: { ...none, complete: 1, playing: 1 }, ratedCount: 1 });
  });

  it.each([2, "abc"])("answers zeros for %s, which no player has", async (id) => {
    expect(await totals(id)).toEqual({ playerCount: 0, byStatus: none, ratedCount: 0, averageRating: null });
  });

  it("needs a session", async () => {
    expect((await get("/api/games/title/1/totals", {})).status).toBe(401);
  });
});

describe("POST /api/games/import", () => {
  it("takes a full batch with the longest Notes", async () => {
    const games = titles.map(({ igdbId }) => ({ igdbId, status: "backlog", notes: "語".repeat(500) }));

    const response = await post("/api/games/import", { games });

    expect(response.status).toBe(200);
    const results = await response.json();
    expect(results).toHaveLength(MAX_CATALOG_LOOKUP);
    expect(results.every((result: { outcome: string }) => result.outcome === "added")).toBe(true);
  });

  it.each([[undefined], ["x"], [[]], [Array(MAX_CATALOG_LOOKUP + 1).fill({ igdbId: 1 })]])(
    "refuses anything but a list of 1 to 500 Games",
    async (games) => {
      expect((await post("/api/games/import", { games })).status).toBe(400);
    }
  );

  it("needs a session", async () => {
    expect((await post("/api/games/import", { games: [{ igdbId: 1 }] }, {})).status).toBe(401);
  });
});

describe("POST /api/igdb/lookup", () => {
  it("finds titles by Catalog id, leaving out unknown ones", async () => {
    const response = await post("/api/igdb/lookup", { igdbIds: [2, 9999] });
    expect(await response.json()).toMatchObject([{ igdbId: 2, title: "Title 2" }]);
  });

  it.each([[undefined], [["1); delete"]], [[1.5]], [Array(MAX_CATALOG_LOOKUP + 1).fill(1)]])(
    "refuses anything but a list of up to 500 Catalog ids",
    async (igdbIds) => {
      expect((await post("/api/igdb/lookup", { igdbIds })).status).toBe(400);
    }
  );
});

describe("POST /api/games/recommendations", () => {
  const recommendations = async (body: unknown = {}, as = token): Promise<Recommendations> => {
    const response = await post("/api/games/recommendations", body, { Authorization: `Bearer ${as}` });
    expect(response.status).toBe(200);
    return response.json();
  };
  const addRated = (igdbId: number, rating: number, as = token) =>
    post(
      "/api/games/import",
      { games: [{ igdbId, status: "complete", rating }] },
      { Authorization: `Bearer ${as}` }
    );
  const highlyRated = [2001, 2002, 2003, 2004, 2005, 2006, 2007];

  it("recommends from the player's own Ratings, and nobody else's", async () => {
    await addRated(1001, 10);

    const mine = await recommendations();
    expect(mine.basedOnTaste).toBe(true);
    expect(mine.titles).toHaveLength(3);
    expect(mine.titles.every(({ igdbId }) => [2001, 2002, 2003, 2007, 2008].includes(igdbId))).toBe(true);

    expect((await recommendations({}, otherToken)).basedOnTaste).toBe(false);
  });

  it.each(["playing", "complete", "backlog", "dropped"])("leaves out a title that is %s", async (status) => {
    await post("/api/games/import", { games: [{ igdbId: 2001, status }] });

    const { titles } = await recommendations({ shown: highlyRated.slice(1) });

    expect(titles).toEqual([]);
  });

  it("repeats nothing already shown, and gives as many as are left", async () => {
    const { titles } = await recommendations({ shown: highlyRated.slice(0, 5) });
    expect(titles.map(({ igdbId }) => igdbId).sort()).toEqual([2006, 2007]);
  });

  it("can give different titles for the same Collection", async () => {
    const draws = await Promise.all(Array.from({ length: 20 }, () => recommendations()));
    expect(new Set(draws.map(({ titles }) => titles[0].igdbId)).size).toBeGreaterThan(1);
  });

  it.each([["x"], [["1"]], [[1.5]]])("refuses anything but Catalog ids as shown", async (shown) => {
    expect((await post("/api/games/recommendations", { shown })).status).toBe(400);
  });

  it("needs a session", async () => {
    expect((await post("/api/games/recommendations", {}, {})).status).toBe(401);
  });
});
