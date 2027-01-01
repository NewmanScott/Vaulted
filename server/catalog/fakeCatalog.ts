import {
  HIGH_CATALOG_RATING,
  MIN_CATALOG_RATINGS,
  type Catalog,
  type CatalogResult,
  type RatedTitle,
  type SimilarTitle,
  type TitleDetails,
} from "./catalog.ts";

/** A title nobody has rated and with no exact release date, developer, publisher, summary or screenshots, unless it says otherwise. `similarTo` holds the ids of the titles it is similar to. */
export type FakeTitle = CatalogResult & Partial<SimilarTitle & TitleDetails>;

const ADVENTURE = { id: 31, name: "Adventure" };
const PUZZLE = { id: 9, name: "Puzzle" };
const RPG = { id: 12, name: "Role-playing (RPG)" };

/** A picture that needs no network, with its number on it to tell it from the others. */
const screenshot = (number: number) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="100%" height="100%" fill="hsl(${number * 50} 35% 30%)"/><text x="640" y="440" font-family="sans-serif" font-size="240" text-anchor="middle" fill="white">${number}</text></svg>`
  )}`;

/** A title to recommend. The end-to-end suite never searches for these, so none may match what it does search for. */
const rated = (
  igdbId: number,
  title: string,
  genres: CatalogResult["genres"],
  catalogRating: number,
  ratingCount: number,
  similarTo: number[] = []
): FakeTitle => ({
  igdbId,
  title,
  coverUrl: null,
  releaseYear: 2019,
  genres,
  platforms: [],
  catalogRating,
  ratingCount,
  similarTo,
});

/** The titles the end-to-end suite searches for, then the ones it is recommended. */
export const CATALOG_FIXTURES: readonly FakeTitle[] = [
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
    releaseDate: "2024-03-01",
    developers: ["Test Studio", "Test Publisher"],
    publishers: ["Test Publisher"],
    summary: [
      "A lighthouse keeper on a drowned coast wakes to find the lamp cold, the boats gone and a stranger's name signed in the log.",
      "Row between the islands by day, mend what the storms have broken, and follow the light back before the tide turns. Every harbour has its own people, its own debts and its own account of the night the lamp went out.",
      "Learn to read the currents, trade with the villages that still have something to spare, and choose who gets the last of the oil. What you keep burning decides which roads stay open through the winter.",
      "The story can be finished alone or with a friend at the oars, and no two crossings are the same: the weather, the wrecks and the voices on the radio all change with the choices you make along the way.",
    ].join("\n\n"),
    screenshots: [1, 2, 3, 4, 5, 6].map(screenshot),
  },
  { igdbId: 1002, title: "Backlog Game", coverUrl: null, releaseYear: 2020, genres: [], platforms: [], similarTo: [1012] },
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
    releaseDate: "2024-Q2",
    developers: ["Window Works"],
    summary: "A short puzzle about opening windows.",
    screenshots: [screenshot(1)],
  },
  // Seven highly rated titles, so asking for others three at a time ends on a batch of one.
  rated(2001, "Ember Trail", [ADVENTURE], 92, 900, [1001]),
  rated(2002, "Lantern Deep", [ADVENTURE, PUZZLE], 88, 400),
  rated(2003, "Tidewalker", [RPG], 85, 200, [1012]),
  rated(2004, "Glass Orchard", [PUZZLE], 90, 300, [1012]),
  rated(2005, "Paper Comet", [{ id: 5, name: "Shooter" }], 80, 150, [1012]),
  rated(2006, "Quiet Harbour", [{ id: 13, name: "Simulator" }], 79, 120, [1012]),
  rated(2007, "Iron Meridian", [RPG, ADVENTURE], 86, 500),
  // Rated by too few people, and rated too low: only ever recommended as similar.
  rated(2008, "Thin Crowd", [ADVENTURE], 95, 12, [1001]),
  rated(2009, "Low Ebb", [ADVENTURE], 55, 800, [1012]),
];

function toRatedTitle({
  similarTo: _,
  releaseDate: __,
  developers: ___,
  publishers: ____,
  summary: _____,
  screenshots: ______,
  catalogRating = null,
  ratingCount = 0,
  ...title
}: FakeTitle): RatedTitle {
  return { ...title, catalogRating, ratingCount };
}

function toCatalogResult(title: FakeTitle): CatalogResult {
  const { catalogRating: _, ratingCount: __, ...result } = toRatedTitle(title);
  return result;
}

/** A Catalog that serves fixed fixtures, for tests and offline development. Never used in production. */
export function createFakeCatalog(fixtures: readonly FakeTitle[] = CATALOG_FIXTURES): Catalog {
  return {
    async search(query) {
      const needle = query.toLowerCase();
      return fixtures.filter((result) => result.title.toLowerCase().includes(needle)).map(toCatalogResult);
    },
    async lookup(igdbIds) {
      return fixtures.filter((result) => igdbIds.includes(result.igdbId)).map(toCatalogResult);
    },
    async details(igdbId) {
      const found = fixtures.find((title) => title.igdbId === igdbId);
      if (!found) return null;
      const { releaseDate = null, developers = [], publishers = [], summary = null, screenshots = [] } = found;
      return { ...toCatalogResult(found), releaseDate, developers, publishers, summary, screenshots };
    },
    async highlyRated(genreIds = []) {
      return fixtures
        .map(toRatedTitle)
        .filter(
          ({ catalogRating, ratingCount, genres }) =>
            (catalogRating ?? 0) >= HIGH_CATALOG_RATING &&
            ratingCount >= MIN_CATALOG_RATINGS &&
            (genreIds.length === 0 || genres.some(({ id }) => genreIds.includes(id)))
        )
        .sort((a, b) => b.catalogRating! - a.catalogRating!);
    },
    async similarTo(igdbIds) {
      return fixtures
        .map((title) => ({
          ...toRatedTitle(title),
          similarTo: (title.similarTo ?? []).filter((id) => igdbIds.includes(id)),
        }))
        .filter(({ similarTo }) => similarTo.length > 0);
    },
  };
}
