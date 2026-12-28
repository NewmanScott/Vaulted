import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createIgdbCatalog, type HttpPost } from "./igdbCatalog.ts";

interface Call {
  url: string;
  body: unknown;
  headers: Record<string, string> | undefined;
}

/** Stands in for Twitch's token endpoint and IGDB's games endpoint, recording every request. */
function fakeIgdb(games: unknown[], tokenExpiresInSeconds = 3600) {
  const calls: Call[] = [];
  let tokensIssued = 0;
  const post: HttpPost = async (url, body, options) => {
    calls.push({ url, body, headers: options?.headers });
    if (url.startsWith("https://id.twitch.tv/oauth2/token")) {
      tokensIssued += 1;
      return { data: { access_token: `token-${tokensIssued}`, expires_in: tokenExpiresInSeconds } };
    }
    if (url === "https://api.igdb.com/v4/games") {
      return { data: games };
    }
    throw new Error(`Unexpected request to ${url}`);
  };
  return { post, calls, gameRequests: () => calls.filter((c) => c.url.startsWith("https://api.igdb.com")) };
}

const credentials = { clientId: "client-abc", clientSecret: "secret-xyz" };

describe("IGDB Catalog search", () => {
  it("maps IGDB games to Catalog results with high-resolution covers and release years", async () => {
    const igdb = fakeIgdb([
      {
        id: 1942,
        name: "The Witcher 3: Wild Hunt",
        cover: { url: "//images.igdb.com/igdb/image/upload/t_thumb/co1wyy.jpg" },
        first_release_date: 1431993600, // 2015-05-19
        genres: [
          { id: 12, name: "Role-playing (RPG)" },
          { id: 31, name: "Adventure" },
        ],
        platforms: [{ id: 6, name: "PC (Microsoft Windows)" }],
      },
      { id: 7, name: "Only A Name" },
    ]);
    const catalog = createIgdbCatalog({ ...credentials, post: igdb.post });

    expect(await catalog.search("witcher")).toEqual([
      {
        igdbId: 1942,
        title: "The Witcher 3: Wild Hunt",
        coverUrl: "https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co1wyy.jpg",
        releaseYear: 2015,
        genres: [
          { id: 12, name: "Role-playing (RPG)" },
          { id: 31, name: "Adventure" },
        ],
        platforms: [{ id: 6, name: "PC (Microsoft Windows)" }],
      },
      { igdbId: 7, title: "Only A Name", coverUrl: null, releaseYear: null, genres: [], platforms: [] },
    ]);
  });

  it("leaves out genres and platforms IGDB gives no name for", async () => {
    const igdb = fakeIgdb([{ id: 7, name: "Gaps", genres: [99, { id: 31, name: "Adventure" }], platforms: [{ id: 6 }] }]);
    const catalog = createIgdbCatalog({ ...credentials, post: igdb.post });

    expect(await catalog.search("gaps")).toMatchObject([{ genres: [{ id: 31, name: "Adventure" }], platforms: [] }]);
  });

  it("escapes quotes and backslashes in the query", async () => {
    const igdb = fakeIgdb([]);
    const catalog = createIgdbCatalog({ ...credentials, post: igdb.post });

    await catalog.search('Say "hi" \\ bye');

    expect(igdb.gameRequests()[0]?.body).toBe(
      'search "Say \\"hi\\" \\\\ bye"; fields name, cover.url, first_release_date, genres.name, platforms.name; limit 10;'
    );
  });

  it("sends the client credentials in the token request body, never in the URL", async () => {
    const igdb = fakeIgdb([]);
    const catalog = createIgdbCatalog({ ...credentials, post: igdb.post });

    await catalog.search("halo");

    const tokenRequest = igdb.calls.find((c) => c.url.startsWith("https://id.twitch.tv"));
    expect(tokenRequest?.url).toBe("https://id.twitch.tv/oauth2/token");
    expect(String(tokenRequest?.body)).toBe(
      "client_id=client-abc&client_secret=secret-xyz&grant_type=client_credentials"
    );
    expect(igdb.gameRequests()[0]?.headers).toMatchObject({
      "Client-ID": "client-abc",
      Authorization: "Bearer token-1",
    });
  });

  it("reuses its access token until shortly before it expires", async () => {
    let now = 0;
    const igdb = fakeIgdb([], 3600);
    const catalog = createIgdbCatalog({ ...credentials, post: igdb.post, now: () => now });

    await catalog.search("a");
    now = 3_500_000; // 58m20s in: still more than a minute left
    await catalog.search("b");
    now = 3_560_000; // under a minute left: refresh
    await catalog.search("c");

    expect(igdb.gameRequests().map((c) => c.headers?.Authorization)).toEqual([
      "Bearer token-1",
      "Bearer token-1",
      "Bearer token-2",
    ]);
  });

  it("keeps a separate token cache per instance", async () => {
    const igdb = fakeIgdb([]);

    await createIgdbCatalog({ ...credentials, post: igdb.post }).search("a");
    await createIgdbCatalog({ ...credentials, post: igdb.post }).search("b");

    expect(igdb.gameRequests().map((c) => c.headers?.Authorization)).toEqual([
      "Bearer token-1",
      "Bearer token-2",
    ]);
  });

  it("fails without calling IGDB when credentials are missing", async () => {
    const igdb = fakeIgdb([]);
    const catalog = createIgdbCatalog({ clientId: "", clientSecret: "", post: igdb.post });

    await expect(catalog.search("halo")).rejects.toThrow("IGDB credentials missing");
    expect(igdb.calls).toEqual([]);
  });
});

describe("IGDB Catalog lookup", () => {
  it("asks for every id in one request and maps what IGDB returns", async () => {
    const igdb = fakeIgdb([{ id: 7, name: "Seven", genres: [{ id: 31, name: "Adventure" }] }]);
    const catalog = createIgdbCatalog({ ...credentials, post: igdb.post });

    expect(await catalog.lookup([7, 8, 9])).toEqual([
      {
        igdbId: 7,
        title: "Seven",
        coverUrl: null,
        releaseYear: null,
        genres: [{ id: 31, name: "Adventure" }],
        platforms: [],
      },
    ]);
    // Without a limit IGDB returns only 10.
    expect(igdb.gameRequests().map((c) => c.body)).toEqual([
      "where id = (7,8,9); fields name, cover.url, first_release_date, genres.name, platforms.name; limit 3;",
    ]);
  });

  it("doesn't call IGDB for no ids", async () => {
    const igdb = fakeIgdb([]);

    expect(await createIgdbCatalog({ ...credentials, post: igdb.post }).lookup([])).toEqual([]);
    expect(igdb.calls).toEqual([]);
  });
});

describe("IGDB rate limit", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("sends at most four requests a second, searches and lookups together", async () => {
    const igdb = fakeIgdb([]);
    const catalog = createIgdbCatalog({ ...credentials, post: igdb.post });

    const all = Promise.all([1, 2, 3].flatMap((id) => [catalog.lookup([id]), catalog.search("halo")]));
    await vi.advanceTimersByTimeAsync(999);
    expect(igdb.gameRequests()).toHaveLength(4);

    await vi.advanceTimersByTimeAsync(1000);
    await all;
    expect(igdb.gameRequests()).toHaveLength(6);
  });
});
