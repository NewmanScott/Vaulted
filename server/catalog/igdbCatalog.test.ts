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

describe("IGDB Catalog details", () => {
  it("names each developer and publisher once, a company that is both under both, and none without a name", async () => {
    const igdb = fakeIgdb([
      {
        id: 7,
        name: "Outer Wilds",
        involved_companies: [
          { id: 1, publisher: true, company: { id: 10, name: "Annapurna Interactive" } },
          { id: 2, developer: true, publisher: false, company: { id: 11, name: "Mobius Digital" } },
          { id: 3, publisher: true, company: { id: 10, name: "Annapurna Interactive" } },
          { id: 4, developer: true, publisher: true, company: 12 },
          5,
          { id: 6, developer: true, publisher: true, company: { id: 13, name: "Both Games" } },
          { id: 7, developer: true, company: { id: 11, name: "Mobius Digital" } },
          { id: 8, developer: false, publisher: false, company: { id: 14, name: "Port House" } },
        ],
      },
    ]);
    const catalog = createIgdbCatalog({ ...credentials, post: igdb.post });

    expect(await catalog.details(7)).toEqual({
      igdbId: 7,
      title: "Outer Wilds",
      coverUrl: null,
      releaseYear: null,
      genres: [],
      platforms: [],
      releaseDate: null,
      developers: ["Mobius Digital", "Both Games"],
      publishers: ["Annapurna Interactive", "Both Games"],
      summary: null,
      screenshots: [],
    });
    const query = igdb.gameRequests()[0].body;
    expect(query).toContain("where id = 7;");
    expect(query).toContain("involved_companies.developer");
    expect(query).toContain("involved_companies.publisher");
    expect(query).toContain("involved_companies.company.name");
  });

  it("lists no developers or publishers when IGDB has none, and answers null for an unknown id", async () => {
    const known = createIgdbCatalog({ ...credentials, post: fakeIgdb([{ id: 7, name: "Only A Name" }]).post });
    expect(await known.details(7)).toMatchObject({ developers: [], publishers: [] });

    const unknown = createIgdbCatalog({ ...credentials, post: fakeIgdb([]).post });
    expect(await unknown.details(8)).toBeNull();
  });
});

describe("IGDB Catalog release date", () => {
  const may19 = 1431993600; // 2015-05-19
  const release = (date: number | undefined, format?: string) => ({
    id: 1,
    date,
    ...(format && { date_format: { id: 2, format } }),
  });

  it.each([
    ["the day", may19, [release(may19, "YYYYMMMMDD")], "2015-05-19"],
    ["the month", 1433030400, [release(1433030400, "YYYYMMMM")], "2015-05"],
    ["the quarter", 1435622400, [release(1435622400, "YYYYQ2")], "2015-Q2"],
    ["only the year", 1451520000, [release(1451520000, "YYYY")], null],
    ["a format it doesn't know", may19, [release(may19, "TBD")], null],
    ["no format", may19, [release(may19), 5, release(undefined, "YYYYMMMMDD")], null],
    ["no release dates", may19, undefined, null],
    ["a day for a later release only", may19, [release(may19, "YYYY"), release(1451520000, "YYYYMMMMDD")], null],
    ["a day on one platform and the year on another", may19, [release(may19, "YYYY"), release(may19, "YYYYMMMMDD")], "2015-05-19"],
    ["no first release", undefined, [release(may19, "YYYYMMMMDD")], null],
  ])("with %s, gives no more than that", async (_, first_release_date, release_dates, expected) => {
    const igdb = fakeIgdb([{ id: 7, name: "Outer Wilds", first_release_date, release_dates }]);
    const catalog = createIgdbCatalog({ ...credentials, post: igdb.post });

    expect(await catalog.details(7)).toMatchObject({
      releaseDate: expected,
      releaseYear: first_release_date ? 2015 : null,
    });
    const query = igdb.gameRequests()[0].body;
    expect(query).toContain("release_dates.date,");
    expect(query).toContain("release_dates.date_format.format");
  });
});

describe("IGDB Catalog summary", () => {
  it.each([
    ["A solar system in a time loop.\n", "A solar system in a time loop."],
    [" \n", null],
    [undefined, null],
  ])("reads %j as %j", async (summary, expected) => {
    const igdb = fakeIgdb([{ id: 7, name: "Outer Wilds", summary }]);
    const catalog = createIgdbCatalog({ ...credentials, post: igdb.post });

    expect(await catalog.details(7)).toMatchObject({ summary: expected });
    expect(igdb.gameRequests()[0].body).toMatch(/fields [^;]*\bsummary\b/);
  });
});

describe("IGDB Catalog screenshots", () => {
  const shot = (name: string) => ({ id: 1, url: `//images.igdb.com/igdb/image/upload/t_thumb/${name}.jpg` });
  const url = (name: string) => `https://images.igdb.com/igdb/image/upload/t_thumb/${name}.jpg`;

  it("gives the first six in IGDB's order, skipping any without an image", async () => {
    const screenshots = [shot("c"), 5, { id: 2 }, ...["a", "b", "f", "e", "d", "g"].map(shot)];
    const igdb = fakeIgdb([{ id: 7, name: "Outer Wilds", screenshots }]);
    const catalog = createIgdbCatalog({ ...credentials, post: igdb.post });

    expect(await catalog.details(7)).toMatchObject({ screenshots: ["c", "a", "b", "f", "e", "d"].map(url) });
    expect(igdb.gameRequests()[0].body).toMatch(/fields [^;]*\bscreenshots\.url\b/);
  });
});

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

const RATED_FIELDS =
  "fields name, cover.url, first_release_date, genres.name, platforms.name, total_rating, total_rating_count;";

describe("IGDB Catalog highly rated titles", () => {
  it("asks for the best rated titles in any of the Genres, leaving out editions and DLC", async () => {
    const igdb = fakeIgdb([
      { id: 7, name: "Seven", genres: [{ id: 31, name: "Adventure" }], total_rating: 91.5, total_rating_count: 800 },
    ]);
    const catalog = createIgdbCatalog({ ...credentials, post: igdb.post });

    expect(await catalog.highlyRated([31, 12])).toEqual([
      {
        igdbId: 7,
        title: "Seven",
        coverUrl: null,
        releaseYear: null,
        genres: [{ id: 31, name: "Adventure" }],
        platforms: [],
        catalogRating: 91.5,
        ratingCount: 800,
      },
    ]);
    expect(igdb.gameRequests().map((c) => c.body)).toEqual([
      `where total_rating >= 75 & total_rating_count >= 50 & version_parent = null & parent_game = null & genres = (31,12); ${RATED_FIELDS} sort total_rating desc; limit 500;`,
    ]);
  });

  it("asks across every Genre when none is given", async () => {
    const igdb = fakeIgdb([]);

    await createIgdbCatalog({ ...credentials, post: igdb.post }).highlyRated();

    expect(igdb.gameRequests()[0].body).not.toContain("genres =");
  });
});

describe("IGDB Catalog similar titles", () => {
  it("finds each similar title once, with every id it is similar to", async () => {
    const answers = [
      [{ id: 1, similar_games: [7, 8] }, { id: 2, similar_games: [8] }, { id: 3 }],
      [{ id: 7, name: "Seven", total_rating: 80, total_rating_count: 9 }, { id: 8, name: "Eight" }],
    ];
    const bodies: unknown[] = [];
    const catalog = createIgdbCatalog({
      ...credentials,
      post: async (url, body) => {
        if (url.includes("oauth2")) return { data: { access_token: "t", expires_in: 3600 } };
        bodies.push(body);
        return { data: answers[bodies.length - 1] };
      },
    });

    expect(await catalog.similarTo([1, 2, 3])).toMatchObject([
      { igdbId: 7, catalogRating: 80, ratingCount: 9, similarTo: [1] },
      { igdbId: 8, catalogRating: null, ratingCount: 0, similarTo: [1, 2] },
    ]);
    expect(bodies).toEqual([
      "where id = (1,2,3); fields similar_games; limit 3;",
      `where id = (7,8); ${RATED_FIELDS} limit 2;`,
    ]);
  });

  it("asks nothing more than it needs to", async () => {
    const igdb = fakeIgdb([{ id: 1 }]);
    const catalog = createIgdbCatalog({ ...credentials, post: igdb.post });

    expect(await catalog.similarTo([])).toEqual([]);
    expect(igdb.calls).toEqual([]);
    expect(await catalog.similarTo([1])).toEqual([]);
    expect(igdb.gameRequests()).toHaveLength(1);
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

  it("holds the requests for recommendations to the same limit", async () => {
    const igdb = fakeIgdb([{ id: 1, name: "One", similar_games: [2] }]);
    const catalog = createIgdbCatalog({ ...credentials, post: igdb.post });

    const all = Promise.all([1, 2].flatMap((id) => [catalog.highlyRated([id]), catalog.similarTo([id])]));
    await vi.advanceTimersByTimeAsync(999);
    expect(igdb.gameRequests()).toHaveLength(4);

    await vi.advanceTimersByTimeAsync(1000);
    await all;
    expect(igdb.gameRequests()).toHaveLength(6);
  });
});
