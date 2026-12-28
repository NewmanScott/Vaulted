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

describe("default fake Catalog fixtures", () => {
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
