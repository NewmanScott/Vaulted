import { describe, expect, it } from "vitest";
import { createVaultedClient, VaultedClientError } from "./vaultedClient.ts";

type Call = { url: string; init: RequestInit };

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** A client whose server answers every request with `respond`, recording what was sent. */
function clientAnswering(
  respond: (call: Call) => Response | Promise<Response>,
  { token = "tok" as string | null } = {}
) {
  const calls: Call[] = [];
  let sessionExpiries = 0;
  const client = createVaultedClient({
    fetch: async (input, init = {}) => {
      const call = { url: String(input), init };
      calls.push(call);
      return respond(call);
    },
    getToken: () => token,
    today: () => "2026-03-10",
    timeZone: () => "Europe/Paris",
    onSessionExpired: () => {
      sessionExpiries++;
    },
  });
  return { client, calls, sessionExpiries: () => sessionExpiries };
}

async function failureOf(promise: Promise<unknown>): Promise<VaultedClientError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(VaultedClientError);
    return error as VaultedClientError;
  }
  throw new Error("Expected the call to fail");
}

const someGame = {
  _id: "g1",
  igdbId: 7,
  title: "Outer Wilds",
  coverUrl: null,
  rating: null,
  notes: "",
  status: "playing",
  startedOn: null,
  finishedOn: null,
  releaseYear: 2019,
  addedAt: "2026-01-01T00:00:00.000Z",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
} as const;

describe("requests", () => {
  it("sends the session token and returns the page of Games", async () => {
    const page = { games: [someGame], total: 1, pages: 1, currentPage: 2 };
    const { client, calls } = clientAnswering(() => json(200, page));

    const result = await client.games.list({
      page: 2,
      search: "outer",
      sort: "title",
      order: "asc",
      limit: 10,
      status: "all",
      platform: 130,
      genre: null,
    });

    expect(result).toEqual(page);
    expect(calls).toHaveLength(1);
    const url = new URL(calls[0].url, "http://vaulted.test");
    expect(url.pathname).toBe("/api/games");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      page: "2",
      search: "outer",
      sort: "title",
      order: "asc",
      limit: "10",
      status: "all",
      platform: "130",
    });
    expect(new Headers(calls[0].init.headers).get("Authorization")).toBe("Bearer tok");
  });

  it("asks which Catalog titles are already in the Collection", async () => {
    const statuses = [{ igdbId: 7, status: "backlog" }];
    const { client, calls } = clientAnswering(() => json(200, statuses));

    await expect(client.games.statusesOf([7, 8])).resolves.toEqual(statuses);
    const url = new URL(calls[0].url, "http://vaulted.test");
    expect(url.pathname).toBe("/api/games/statuses");
    expect(url.searchParams.get("igdbIds")).toBe("7,8");
  });

  it("asks nothing when there are no Catalog titles", async () => {
    const { client, calls } = clientAnswering(() => json(200, []));

    await expect(client.games.statusesOf([])).resolves.toEqual([]);
    expect(calls).toHaveLength(0);
  });
});

describe("a title's page", () => {
  it("asks for the title and the player's Game by Catalog id, and null means it isn't in the Collection", async () => {
    const { client, calls } = clientAnswering(({ url }) =>
      json(200, url.includes("igdb") ? { igdbId: 7, title: "Outer Wilds", publishers: ["Annapurna Interactive"] } : null)
    );

    await expect(client.catalog.title(7)).resolves.toMatchObject({ publishers: ["Annapurna Interactive"] });
    await expect(client.games.ofTitle(7)).resolves.toBeNull();
    expect(calls.map(({ url }) => url)).toEqual(["/api/igdb/titles/7", "/api/games/title/7"]);
  });

  it("asks for the title's totals across players", async () => {
    const totals = { playerCount: 0, byStatus: {}, ratedCount: 0, averageRating: null };
    const { client, calls } = clientAnswering(() => json(200, totals));
    await expect(client.games.titleTotals(7)).resolves.toEqual(totals);
    expect(calls[0].url).toBe("/api/games/title/7/totals");
  });

  it("asks for the titles similar to it", async () => {
    const similar = [{ igdbId: 8, title: "Firewatch", coverUrl: null }];
    const { client, calls } = clientAnswering(() => json(200, similar));
    await expect(client.catalog.similar(7)).resolves.toEqual(similar);
    expect(calls[0].url).toBe("/api/igdb/titles/7/similar");
  });

  it("tells an unknown title from a Catalog that can't be reached", async () => {
    const unknown = clientAnswering(() => json(404, { error: "The Catalog has no such title." }));
    expect(await failureOf(unknown.client.catalog.title(7))).toMatchObject({ status: 404 });

    const down = clientAnswering(() => json(502, { error: "The Catalog isn't answering right now." }));
    expect(await failureOf(down.client.catalog.title(7))).toMatchObject({
      status: 502,
      message: "The Catalog isn't answering right now.",
    });
  });

  it("doesn't take a server without these routes, which answers with the page itself, for an answer", async () => {
    const { client } = clientAnswering(() => new Response("<!doctype html>"));
    expect((await failureOf(client.catalog.title(7))).message).toContain("Restart the server");
    expect((await failureOf(client.catalog.similar(7))).message).toContain("Restart the server");
    expect((await failureOf(client.games.ofTitle(7))).message).toContain("Restart the server");
    expect((await failureOf(client.games.titleTotals(7))).message).toContain("Restart the server");
  });
});

describe("error messages", () => {
  const newGame = {
    igdbId: 7,
    title: "Outer Wilds",
    coverUrl: null,
    releaseYear: 2019,
    genres: [{ id: 31, name: "Adventure" }],
    platforms: [{ id: 6, name: "PC (Microsoft Windows)" }],
    status: "backlog" as const,
  };

  it("sends the Game to add as JSON, with the day it is for the player", async () => {
    const { client, calls } = clientAnswering(() => json(201, someGame));

    expect(await client.games.add(newGame)).toEqual(someGame);
    expect(calls[0].init.method).toBe("POST");
    expect(new Headers(calls[0].init.headers).get("Content-Type")).toBe("application/json");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ ...newGame, today: "2026-03-10" });
  });

  it("sends the day it is for the player with every change to a Game", async () => {
    const { client, calls } = clientAnswering(() => json(200, someGame));

    await client.games.update("g1", { status: "complete" });

    expect(calls[0].init.method).toBe("PATCH");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ status: "complete", today: "2026-03-10" });
  });

  it("uses the server's message when it gives one", async () => {
    const { client } = clientAnswering(() =>
      json(409, { error: "This game is already in your collection" })
    );

    const error = await failureOf(client.games.add(newGame));

    expect(error.status).toBe(409);
    expect(error.message).toBe("This game is already in your collection");
  });

  it("falls back to wording naming the Game when the server gives no message", async () => {
    const { client } = clientAnswering(() => new Response("oops", { status: 500 }));

    const error = await failureOf(client.games.add(newGame));

    expect(error.status).toBe(500);
    expect(error.message).toBe("Outer Wilds wasn't added. Try again.");
  });
});

describe("failures the user can't fix by retrying input", () => {
  it("explains a disconnected database, whatever the server says", async () => {
    const { client } = clientAnswering(() => json(503, { error: "Database not connected" }));

    const error = await failureOf(client.games.update("g1", { rating: 8 }));

    expect(error.status).toBe(503);
    expect(error.message).toBe(
      "The database isn't connected. Check MONGODB_URI and restart the server."
    );
  });

  it("explains an unreachable server", async () => {
    const { client } = clientAnswering(() => {
      throw new TypeError("Failed to fetch");
    });

    const error = await failureOf(client.games.remove({ _id: "g1", title: "Outer Wilds" }));

    expect(error.status).toBeNull();
    expect(error.message).toBe("Can't reach the server. Check your connection and try again.");
  });

  it("says the profile service is missing when its route is not found", async () => {
    const { client } = clientAnswering(() => json(404, { error: "Not found" }));

    const error = await failureOf(client.auth.updateProfile({
      firstName: "Ada",
      lastName: "",
      email: "",
      dateOfBirth: "",
    }));

    expect(error.message).toBe("The profile service isn't reachable. Restart the server and try again.");
  });

  it("keeps the server's message for a Game that no longer exists", async () => {
    const { client } = clientAnswering(() => json(404, { error: "Game not found" }));

    const error = await failureOf(client.games.remove({ _id: "g1", title: "Outer Wilds" }));

    expect(error.message).toBe("Game not found");
  });
});

describe("expired sessions", () => {
  it("ends the session when the server rejects the token", async () => {
    const { client, sessionExpiries } = clientAnswering(() =>
      json(401, { error: "Invalid or expired session. Please log in again." })
    );

    const error = await failureOf(client.games.list({
      page: 1, search: "", sort: "addedAt", order: "desc", limit: 10, status: "all", platform: null, genre: null,
    }));

    expect(error.status).toBe(401);
    expect(sessionExpiries()).toBe(1);
  });

  it("leaves the session alone when a login is refused without a token", async () => {
    const { client, calls, sessionExpiries } = clientAnswering(
      () => json(401, { error: "Invalid username or password" }),
      { token: null }
    );

    const error = await failureOf(client.auth.login("ada", "wrong-pass"));

    expect(error.message).toBe("Invalid username or password");
    expect(new Headers(calls[0].init.headers).has("Authorization")).toBe(false);
    expect(sessionExpiries()).toBe(0);
  });
});

describe("changing the password", () => {
  it("sends both passwords and returns the new session token", async () => {
    const { client, calls } = clientAnswering(() => json(200, { token: "new" }));

    expect(await client.auth.changePassword("old-pass", "new-pass")).toEqual({ token: "new" });
    expect(calls[0]).toMatchObject({ url: "/api/auth/password", init: { method: "POST" } });
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ currentPassword: "old-pass", newPassword: "new-pass" });
  });

  it("keeps the session when the current password is wrong", async () => {
    const { client, sessionExpiries } = clientAnswering(() =>
      json(400, { error: "Your current password is wrong" })
    );

    const error = await failureOf(client.auth.changePassword("nope", "new-pass"));

    expect(error.message).toBe("Your current password is wrong");
    expect(sessionExpiries()).toBe(0);
  });

  it("keeps the new session when a request sent with the old token is refused late", async () => {
    let token = "old";
    let expiries = 0;
    const client = createVaultedClient({
      fetch: async () => {
        token = "new";
        return json(401, { error: "Invalid or expired session. Please log in again." });
      },
      getToken: () => token,
      today: () => "2026-03-10",
      timeZone: () => "Europe/Paris",
      onSessionExpired: () => {
        expiries++;
      },
    });

    await failureOf(client.auth.me());

    expect(expiries).toBe(0);
  });

  it("keeps the session when the old token is refused before the new one arrives", async () => {
    let finishChange = (_: Response) => {};
    const { client, sessionExpiries } = clientAnswering(({ url }) =>
      url === "/api/auth/password"
        ? new Promise<Response>((resolve) => (finishChange = resolve))
        : json(401, { error: "Invalid or expired session. Please log in again." })
    );

    const change = client.auth.changePassword("old-pass", "new-pass");
    await failureOf(client.auth.me());
    finishChange(json(200, { token: "new" }));

    expect(await change).toEqual({ token: "new" });
    expect(sessionExpiries()).toBe(0);
  });

  it("ends the session when the change itself is refused for an expired one", async () => {
    const { client, sessionExpiries } = clientAnswering(() => json(401, { error: "Login required" }));

    await failureOf(client.auth.changePassword("old-pass", "new-pass"));

    expect(sessionExpiries()).toBe(1);
  });
});

describe("deleting the account", () => {
  it("sends the password", async () => {
    const { client, calls } = clientAnswering(() => json(200, { message: "Account deleted" }));

    await client.auth.deleteAccount("my-pass");
    expect(calls[0]).toMatchObject({ url: "/api/auth/delete", init: { method: "POST" } });
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ password: "my-pass" });
  });

  it("keeps the session when the account wasn't deleted", async () => {
    const { client, sessionExpiries } = clientAnswering(() => json(400, { error: "Your current password is wrong" }));

    const error = await failureOf(client.auth.deleteAccount("nope"));

    expect(error.message).toBe("Your current password is wrong");
    expect(sessionExpiries()).toBe(0);
  });
});

describe("Stats", () => {
  const stats = {
    totalGames: 2,
    byStatus: { playing: 1, complete: 1, backlog: 0, dropped: 0 },
    ratedCount: 1,
    unratedCount: 1,
    averageRating: 8,
    byRating: [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0],
    topRated: { title: "Outer Wilds", rating: 8 },
    bottomRated: { title: "Outer Wilds", rating: 8 },
    completionRate: 100,
    finishedThisYear: 0,
    byPlatform: [
      { id: 130, name: "Nintendo Switch", count: 1, ratedCount: 1, averageRating: 8 },
      { id: null, name: "Not set", count: 1, ratedCount: 0, averageRating: null },
    ],
    byGenre: [{ id: null, name: "Not set", count: 2, ratedCount: 1, averageRating: 8 }],
    byMonth: Array.from({ length: 12 }, (_, i) => ({ month: `2025-${String(i + 1).padStart(2, "0")}`, added: i, finished: 0 })),
    undatedCount: 1,
    byDecade: [{ decade: 2010, count: 1 }],
    noReleaseYearCount: 1,
    waitingLongest: [
      { igdbId: 7, title: "Outer Wilds", coverUrl: null, addedAt: "2026-01-01T00:00:00.000Z" },
      { igdbId: 8, title: "Tunic", coverUrl: "https://example.com/tunic.jpg", addedAt: null },
    ],
  };

  it("returns the Stats of the Collection, by the months where the player is, without removed Games waiting", async () => {
    const { client, calls } = clientAnswering(() => json(200, stats));

    expect(await client.games.stats({ exclude: ["g3", "g4"] })).toEqual(stats);
    expect(calls[0].url).toBe("/api/games/stats?timeZone=Europe%2FParis&exclude=g3%2Cg4");
  });

  it("says the stats service is missing when the answer isn't Stats", async () => {
    const { client } = clientAnswering(
      () => new Response("<!doctype html><title>Vaulted</title>", { status: 200 })
    );

    const error = await failureOf(client.games.stats({ exclude: [] }));

    expect(error.message).toBe("The stats service isn't reachable. Restart the server and try again.");
  });

  it.each([
    ["has no completion rate", { ...stats, completionRate: undefined }],
    ["has no count finished this year", { ...stats, finishedThisYear: undefined }],
    ["has no counts by Rating", { ...stats, byRating: undefined }],
    ["has too few counts by Rating", { ...stats, byRating: [0, 1] }],
    ["has no Platform breakdown", { ...stats, byPlatform: undefined }],
    ["has no Genre breakdown", { ...stats, byGenre: undefined }],
    ["has no counts by month", { ...stats, byMonth: undefined }],
    ["has too few counts by month", { ...stats, byMonth: stats.byMonth.slice(1) }],
    ["has a month without a count", { ...stats, byMonth: stats.byMonth.map(({ month }) => ({ month, added: 1 })) }],
    ["has no count of undated Games", { ...stats, undatedCount: undefined }],
    ["has no counts by decade", { ...stats, byDecade: undefined }],
    ["has a decade without a count", { ...stats, byDecade: [{ decade: 2010 }] }],
    ["has no count of Games with no release year", { ...stats, noReleaseYearCount: undefined }],
    ["has no Games waiting longest", { ...stats, waitingLongest: undefined }],
    ["has a Game waiting without a title", { ...stats, waitingLongest: [{ igdbId: 7, coverUrl: null, addedAt: null }] }],
    ["has a row without a count", { ...stats, byGenre: [{ id: 9, name: "Puzzle", ratedCount: 0, averageRating: null }] }],
    ["has a row without a count of Ratings", { ...stats, byGenre: [{ id: 9, name: "Puzzle", count: 1, averageRating: null }] }],
    ["has a row without an average", { ...stats, byPlatform: [{ id: 6, name: "PC", count: 1, ratedCount: 0 }] }],
  ])("says the stats service is missing when the answer %s", async (_, answer) => {
    const { client } = clientAnswering(() => json(200, answer));

    const error = await failureOf(client.games.stats({ exclude: [] }));

    expect(error.message).toBe("The stats service isn't reachable. Restart the server and try again.");
  });

  it("falls back to the stats wording when loading fails without a message", async () => {
    const { client } = clientAnswering(() => new Response("", { status: 500 }));

    const error = await failureOf(client.games.stats({ exclude: [] }));

    expect(error.message).toBe("Your stats couldn't be loaded. Try again.");
  });
});

describe("Year in review", () => {
  const review = {
    years: [
      {
        year: "2025",
        total: 1,
        byMonth: [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        topRated: [{ title: "Outer Wilds", rating: 8 }],
        averageDays: 3.5,
        fastest: { igdbId: 11737, title: "Outer Wilds", days: 3 },
        slowest: { igdbId: 1942, title: "The Witcher 3", days: 4 },
      },
    ],
    undatedCount: 2,
  };

  it("returns the Year in review of the Collection", async () => {
    const { client, calls } = clientAnswering(() => json(200, review));

    expect(await client.games.yearInReview()).toEqual(review);
    expect(calls[0].url).toBe("/api/games/year-in-review");
  });

  it("says the service is missing when an out-of-date server answers with the page", async () => {
    const { client } = clientAnswering(
      () => new Response("<!doctype html><title>Vaulted</title>", { status: 200 })
    );

    const error = await failureOf(client.games.yearInReview());

    expect(error.message).toBe("Year in review isn't reachable. Restart the server and try again.");
  });
});

describe("suggesting what to play next", () => {
  it("asks for a Game other than the one shown, leaving out removed ones", async () => {
    const suggestion = { game: { ...someGame, status: "backlog" }, hasAnother: true };
    const { client, calls } = clientAnswering(() => json(200, suggestion));

    expect(await client.games.suggest({ mode: "longest", after: "g2", exclude: ["g3", "g4"] })).toEqual(suggestion);

    const url = new URL(calls[0].url, "http://localhost");
    expect(url.pathname).toBe("/api/games/suggestion");
    expect(Object.fromEntries(url.searchParams)).toEqual({ mode: "longest", after: "g2", exclude: "g3,g4" });
  });

  it("words a failure the server doesn't explain", async () => {
    const { client } = clientAnswering(() => json(500, {}));
    const error = await failureOf(client.games.suggest({ mode: "random", exclude: [] }));
    expect(error.message).toBe("A Game couldn't be suggested. Try again.");
  });

  it("says the service is missing when an out-of-date server answers with the page", async () => {
    const { client } = clientAnswering(
      () => new Response("<!doctype html><title>Vaulted</title>", { status: 200 })
    );
    const error = await failureOf(client.games.suggest({ mode: "random", exclude: [] }));
    expect(error.message).toBe("Suggestions aren't reachable. Restart the server and try again.");
  });
});

describe("recommending titles", () => {
  it("sends the ids already shown, and returns the titles", async () => {
    const recommendations = { titles: [], basedOnTaste: true };
    const { client, calls } = clientAnswering(() => json(200, recommendations));

    expect(await client.games.recommend(new Set([7, 8]))).toEqual(recommendations);

    expect(calls[0]).toMatchObject({ url: "/api/games/recommendations", init: { method: "POST" } });
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ shown: [7, 8] });
  });

  it("words a failure the server doesn't explain", async () => {
    const { client } = clientAnswering(() => json(500, {}));
    const error = await failureOf(client.games.recommend([]));
    expect(error.message).toBe("Recommendations couldn't be loaded. Try again.");
  });

  it("says the service is missing when the server is out of date", async () => {
    const { client } = clientAnswering(() => new Response("Cannot POST", { status: 404 }));
    const error = await failureOf(client.games.recommend([]));
    expect(error.message).toBe("Recommendations aren't reachable. Restart the server and try again.");
  });
});

describe("reading every Game", () => {
  it("returns the whole Collection, sending the token in the header and never in the URL", async () => {
    const { client, calls } = clientAnswering(() => json(200, [someGame]));

    expect(await client.games.all()).toEqual([someGame]);
    expect(calls[0].url).toBe("/api/games/all");
    expect(new Headers(calls[0].init.headers).get("Authorization")).toBe("Bearer tok");
  });

  it("words a failure the server doesn't explain", async () => {
    const { client } = clientAnswering(() => json(500, {}));
    const error = await failureOf(client.games.all());
    expect(error.message).toBe("Your Collection couldn't be exported. Try again.");
  });

  it("says the service is missing when an out-of-date server answers with the page", async () => {
    const { client } = clientAnswering(
      () => new Response("<!doctype html><title>Vaulted</title>", { status: 200 })
    );
    const error = await failureOf(client.games.all());
    expect(error.message).toBe("Export isn't reachable. Restart the server and try again.");
  });
});

describe("account and Catalog", () => {
  it("loads the signed-in account", async () => {
    const account = {
      id: "u1", username: "ada", firstName: "Ada", lastName: "", email: "", dateOfBirth: "",
    };
    const { client, calls } = clientAnswering(() => json(200, account));

    expect(await client.auth.me()).toEqual(account);
    expect(calls[0].url).toBe("/api/auth/me");
  });

  it("searches the Catalog", async () => {
    const results = [{ igdbId: 7, title: "Outer Wilds", coverUrl: null, releaseYear: 2019 }];
    const { client, calls } = clientAnswering(() => json(200, results));

    expect(await client.catalog.search("outer")).toEqual(results);
    expect(calls[0].url).toBe("/api/igdb/search");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ query: "outer" });
  });
});

describe("importing", () => {
  it("sends the Games to import and answers what became of each", async () => {
    const results = [{ igdbId: 7, outcome: "added" }];
    const { client, calls } = clientAnswering(() => json(200, results));
    const game = { igdbId: 7, status: "backlog", rating: null, notes: "", startedOn: null, finishedOn: null } as const;

    await expect(client.games.import([game])).resolves.toEqual(results);
    expect(calls[0]).toMatchObject({ url: "/api/games/import", init: { method: "POST" } });
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ games: [game] });
  });

  it("checks the Collection and the Catalog in batches the server takes", async () => {
    const { client, calls } = clientAnswering(() => json(200, [{ igdbId: 1 }]));
    const ids = Array.from({ length: 501 }, (_, i) => i + 1);

    await expect(client.games.statusesOf(ids)).resolves.toHaveLength(6);
    await expect(client.catalog.lookup(ids)).resolves.toHaveLength(2);
    expect(calls).toHaveLength(8);
  });
});
