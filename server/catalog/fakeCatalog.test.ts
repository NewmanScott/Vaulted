import { describe, expect, it } from "vitest";
import { createFakeCatalog } from "./fakeCatalog.ts";

describe("fake Catalog", () => {
  const catalog = createFakeCatalog([
    { igdbId: 1, title: "Backlog Game", coverUrl: null, releaseYear: 2020, genres: [], platforms: [] },
    { igdbId: 2, title: "Stats Backlog Game", coverUrl: null, releaseYear: 2022, genres: [], platforms: [] },
    { igdbId: 3, title: "Vault Bottom Pick", coverUrl: null, releaseYear: 2024, genres: [], platforms: [] },
  ]);

  it("matches titles as a substring, ignoring case", async () => {
    const results = await catalog.search("bACKLOG g");

    expect(results.map((r) => r.title)).toEqual(["Backlog Game", "Stats Backlog Game"]);
  });

  it("returns the full Catalog result for a match", async () => {
    expect(await catalog.search("vault")).toEqual([
      { igdbId: 3, title: "Vault Bottom Pick", coverUrl: null, releaseYear: 2024, genres: [], platforms: [] },
    ]);
  });

  it("returns nothing when no title matches", async () => {
    expect(await catalog.search("Zelda")).toEqual([]);
  });

  it("looks titles up by Catalog id, leaving out ids it doesn't have", async () => {
    const results = await catalog.lookup([3, 99, 1]);

    expect(results.map((r) => r.title).sort()).toEqual(["Backlog Game", "Vault Bottom Pick"]);
  });
});

describe("fake Catalog ratings", () => {
  const plain = { coverUrl: null, releaseYear: 2020, platforms: [] };
  const [adventure, puzzle] = [{ id: 31, name: "Adventure" }, { id: 9, name: "Puzzle" }];
  const catalog = createFakeCatalog([
    { ...plain, igdbId: 1, title: "Good", genres: [adventure], catalogRating: 80, ratingCount: 50, similarTo: [4] },
    { ...plain, igdbId: 2, title: "Best", genres: [puzzle, adventure], catalogRating: 90, ratingCount: 500 },
    { ...plain, igdbId: 3, title: "Too few ratings", genres: [adventure], catalogRating: 99, ratingCount: 49 },
    { ...plain, igdbId: 4, title: "Too low", genres: [adventure], catalogRating: 74, ratingCount: 500 },
    { ...plain, igdbId: 5, title: "Not rated", genres: [adventure], similarTo: [4, 2] },
  ]);
  const titles = (results: { title: string }[]) => results.map(({ title }) => title);

  it("finds highly rated titles, best first, in any of the Genres given", async () => {
    expect(titles(await catalog.highlyRated())).toEqual(["Best", "Good"]);
    expect(titles(await catalog.highlyRated([9]))).toEqual(["Best"]);
    expect(titles(await catalog.highlyRated([9, 31]))).toEqual(["Best", "Good"]);
  });

  it("finds titles similar to any of the ids, saying which", async () => {
    expect(await catalog.similarTo([4, 1])).toMatchObject([
      { title: "Good", catalogRating: 80, ratingCount: 50, similarTo: [4] },
      { title: "Not rated", catalogRating: null, ratingCount: 0, similarTo: [4] },
    ]);
  });

  it("keeps ratings out of searches and lookups, as IGDB does", async () => {
    const good = { ...plain, igdbId: 1, title: "Good", genres: [adventure] };
    expect(await catalog.search("good")).toEqual([good]);
    expect(await catalog.lookup([1])).toEqual([good]);
  });
});

describe("default fake Catalog fixtures", () => {
  it("give a title's release date, developers and publishers with its details only, and null for an unknown id", async () => {
    const catalog = createFakeCatalog();

    expect(await catalog.details(1001)).toMatchObject({
      title: "Playwright Test Game",
      releaseDate: "2024-03-01",
      developers: ["Test Studio", "Test Publisher"],
      publishers: ["Test Publisher"],
    });
    expect(await catalog.details(1002)).toMatchObject({
      title: "Backlog Game",
      releaseDate: null,
      developers: [],
      publishers: [],
    });
    expect(await catalog.details(9999)).toBeNull();
    const [found] = await catalog.search("Playwright");
    for (const key of ["releaseDate", "developers", "publishers"]) expect(found).not.toHaveProperty(key);
  });

  it("have titles with a long summary, a short one and none, and give it with the details only", async () => {
    const catalog = createFakeCatalog();

    expect((await catalog.details(1001))?.summary?.length).toBeGreaterThan(600);
    expect((await catalog.details(1012))?.summary).toBe("A short puzzle about opening windows.");
    expect((await catalog.details(1002))?.summary).toBeNull();
    expect((await catalog.search("Playwright"))[0]).not.toHaveProperty("summary");
    expect((await catalog.lookup([1001]))[0]).not.toHaveProperty("summary");
  });

  it("have titles with six screenshots, one and none, and give them with the details only", async () => {
    const catalog = createFakeCatalog();

    expect((await catalog.details(1001))?.screenshots).toHaveLength(6);
    expect((await catalog.details(1012))?.screenshots).toHaveLength(1);
    expect((await catalog.details(1002))?.screenshots).toEqual([]);
    expect((await catalog.search("Playwright"))[0]).not.toHaveProperty("screenshots");
  });

  it.each([
    "Playwright Test Game",
    "Backlog Game",
    "Stats Playing Game",
    "Stats Complete Game",
    "Stats Backlog Game",
    "Stats Dropped Game",
    "Stats Rated Alpha",
    "Stats Rated Beta",
    "Vault Bottom Pick",
    "Stats Notes One",
    "Stats Notes Two",
    "Stats Refresh Game",
  ])("include %s, which the end-to-end suite searches for", async (title) => {
    const results = await createFakeCatalog().search(title);

    expect(results.map((r) => r.title)).toContain(title);
  });

  it("have titles with no platforms, one and several", async () => {
    const platformCount = async (title: string) => (await createFakeCatalog().search(title))[0].platforms.length;

    expect(await platformCount("Vault Bottom Pick")).toBe(0);
    expect(await platformCount("Stats Refresh Game")).toBe(1);
    expect(await platformCount("Playwright Test Game")).toBeGreaterThan(1);
  });
});
