import type { Catalog, CatalogResult } from "./catalog.ts";

/** Exactly the titles the end-to-end suite searches for, and nothing else. */
export const CATALOG_FIXTURES: readonly CatalogResult[] = [
  {
    igdbId: 1001,
    title: "Playwright Test Game",
    coverUrl: null,
    releaseYear: 2024,
    genres: [
      { id: 12, name: "Role-playing (RPG)" },
      { id: 31, name: "Adventure" },
    ],
    platforms: [
      { id: 6, name: "PC (Microsoft Windows)" },
      { id: 130, name: "Nintendo Switch" },
      { id: 167, name: "PlayStation 5" },
    ],
  },
  { igdbId: 1002, title: "Backlog Game", coverUrl: null, releaseYear: 2020, genres: [], platforms: [] },
  { igdbId: 1003, title: "Stats Playing Game", coverUrl: null, releaseYear: 2024, genres: [], platforms: [] },
  { igdbId: 1004, title: "Stats Complete Game", coverUrl: null, releaseYear: 2023, genres: [], platforms: [] },
  { igdbId: 1005, title: "Stats Backlog Game", coverUrl: null, releaseYear: 2022, genres: [], platforms: [] },
  { igdbId: 1006, title: "Stats Dropped Game", coverUrl: null, releaseYear: 2021, genres: [], platforms: [] },
  { igdbId: 1007, title: "Stats Rated Alpha", coverUrl: null, releaseYear: 2024, genres: [], platforms: [] },
  { igdbId: 1008, title: "Stats Rated Beta", coverUrl: null, releaseYear: 2023, genres: [], platforms: [] },
  { igdbId: 1009, title: "Vault Bottom Pick", coverUrl: null, releaseYear: 2024, genres: [], platforms: [] },
  { igdbId: 1010, title: "Stats Notes One", coverUrl: null, releaseYear: 2024, genres: [], platforms: [] },
  { igdbId: 1011, title: "Stats Notes Two", coverUrl: null, releaseYear: 2023, genres: [], platforms: [] },
  {
    igdbId: 1012,
    title: "Stats Refresh Game",
    coverUrl: null,
    releaseYear: 2024,
    genres: [{ id: 9, name: "Puzzle" }],
    platforms: [{ id: 130, name: "Nintendo Switch" }],
  },
];

/** A Catalog that serves fixed fixtures, for tests and offline development. Never used in production. */
export function createFakeCatalog(fixtures: readonly CatalogResult[] = CATALOG_FIXTURES): Catalog {
  return {
    async search(query) {
      const needle = query.toLowerCase();
      return fixtures
        .filter((result) => result.title.toLowerCase().includes(needle))
        .map((result) => ({ ...result }));
    },
    async lookup(igdbIds) {
      return fixtures.filter((result) => igdbIds.includes(result.igdbId)).map((result) => ({ ...result }));
    },
  };
}
