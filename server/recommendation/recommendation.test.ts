import { describe, expect, it } from "vitest";
import type { RatedTitle, SimilarTitle } from "../catalog/catalog.ts";
import { recommend, scoreOf, tasteFrom, type TasteGame } from "./recommendation.ts";

const ADVENTURE = { id: 31, name: "Adventure" };
const PUZZLE = { id: 9, name: "Puzzle" };
const RPG = { id: 12, name: "Role-playing (RPG)" };
const SHOOTER = { id: 5, name: "Shooter" };

let nextId = 1;
const game = (title: string, rating: number | null, ...genres: TasteGame["genres"]): TasteGame => ({
  igdbId: nextId++,
  title,
  rating,
  genres,
});

const title = (igdbId: number, changes: Partial<RatedTitle> = {}): RatedTitle => ({
  igdbId,
  title: `Title ${igdbId}`,
  coverUrl: null,
  releaseYear: 2020,
  genres: [ADVENTURE],
  platforms: [],
  catalogRating: 90,
  ratingCount: 950,
  ...changes,
});

/** Average 6. Adventure: (4 + 3) / 5 = 1.4. Puzzle: (-4 - 3) / 5 = -1.4. RPG: 0 / 4 = 0. */
const mixed = [
  game("Outer Wilds", 10, ADVENTURE),
  game("Firewatch", 9, ADVENTURE),
  game("Blocks", 2, PUZZLE),
  game("Tiles", 3, PUZZLE),
  game("Average Quest", 6, RPG),
];

/** Always draws the best-scoring title left. */
const best = () => 0;
/** Always draws the last title it may. */
const last = () => 0.999999;

const draw = (
  games: TasteGame[],
  highlyRated: RatedTitle[],
  { similar = [], shown = [], random = best }: { similar?: SimilarTitle[]; shown?: number[]; random?: () => number } = {}
) => recommend({ games, taste: tasteFrom(games), highlyRated, similar, shown, random });

const ids = (result: ReturnType<typeof recommend>) => result.titles.map(({ igdbId }) => igdbId);

describe("taste", () => {
  it("weighs each Genre by how far its Ratings are from the player's average", () => {
    const taste = tasteFrom(mixed);

    expect(taste.byGenre.get(ADVENTURE.id)).toBeCloseTo(1.4);
    expect(taste.byGenre.get(PUZZLE.id)).toBeCloseTo(-1.4);
    expect(taste.byGenre.get(RPG.id)).toBe(0);
    expect(taste.likedGenreIds).toEqual([ADVENTURE.id]);
  });

  it("with four rated Games counts only those rated 7 or more, above 6", () => {
    const taste = tasteFrom([...mixed.slice(0, 4), game("Not rated", null, SHOOTER)]);

    // (4 + 3) / 5; Puzzle's Games are too low to count, so it is not disliked either.
    expect([...taste.byGenre]).toEqual([[ADVENTURE.id, 1.4]]);
  });

  it("counts the same way when five or more Ratings are all equal", () => {
    const same = (rating: number) => tasteFrom(Array.from({ length: 5 }, () => game("Same", rating, ADVENTURE)));

    expect([...same(8).byGenre]).toEqual([[ADVENTURE.id, 1.25]]); // 5 × 2 / 8
    expect(same(6)).toEqual({ byGenre: new Map(), likedGenreIds: [], favourites: [] });
  });

  it("keeps the top three liked Genres and the five highest-rated Games rated 7 or more", () => {
    const taste = tasteFrom([
      game("Seven", 7, SHOOTER),
      game("Ten", 10, ADVENTURE),
      game("Eight", 8, PUZZLE),
      game("Nine", 9, RPG),
      game("Another ten", 10, ADVENTURE),
      game("Another nine", 9, RPG),
      game("Zero", 0, { id: 99, name: "Sport" }),
    ]);

    expect(taste.likedGenreIds).toEqual([ADVENTURE.id, RPG.id, PUZZLE.id]);
    expect(taste.favourites.map((favourite) => favourite.title)).toEqual([
      "Ten",
      "Another ten",
      "Nine",
      "Another nine",
      "Eight",
    ]);
  });
});

describe("score", () => {
  const taste = tasteFrom(mixed);

  it("is half Genre fit, 30% Catalog rating and 20% similarity", () => {
    // Fit 1; (950 × 90 + 50 × 70) / 1000 = 89; similar to a 10.
    expect(scoreOf(title(100), 10, taste)).toBeCloseTo(0.5 + 0.267 + 0.2);
    expect(scoreOf(title(100), 0, taste)).toBeCloseTo(0.767);
  });

  it("averages the title's Genres, taking one the player hasn't rated as 0", () => {
    // (1.4 + 0) / 2 = 0.7, half the strongest like: three quarters of the way up the range.
    expect(scoreOf(title(100, { genres: [ADVENTURE, SHOOTER] }), 0, taste)).toBeCloseTo(0.375 + 0.267);
    expect(scoreOf(title(100, { genres: [] }), 0, taste)).toBeCloseTo(0.25 + 0.267);
  });

  it("is lowered by a Genre the player rates below their own average", () => {
    expect(scoreOf(title(100, { genres: [PUZZLE] }), 0, taste)).toBeCloseTo(0.267);
  });

  it("pulls a Catalog rating toward the average when it has few ratings", () => {
    // (50 × 90 + 50 × 70) / 100 = 80
    expect(scoreOf(title(100, { ratingCount: 50 }), 0, taste)).toBeCloseTo(0.5 + 0.24);
    expect(scoreOf(title(100, { catalogRating: null, ratingCount: 0 }), 0, taste)).toBeCloseTo(0.5 + 0.21);
  });
});

describe("recommending", () => {
  it("gives three titles, with the reason for each", () => {
    const [outerWilds, firewatch] = mixed;
    const result = draw(mixed, [title(100), title(101, { genres: [PUZZLE, ADVENTURE] }), title(102, { genres: [PUZZLE] })], {
      similar: [
        { ...title(100), similarTo: [firewatch.igdbId, outerWilds.igdbId] },
        { ...title(103), similarTo: [firewatch.igdbId] },
      ],
    });

    expect(result.basedOnTaste).toBe(true);
    expect(result.titles.map(({ igdbId, reason }) => [igdbId, reason])).toEqual([
      [100, "Because you rated Outer Wilds 10"],
      [103, "Because you rated Firewatch 9"],
      [101, "Because you rate Adventure highly"],
    ]);
    // What the player gets is the title and the reason, not the numbers behind them.
    expect(Object.keys(result.titles[0]).sort()).toEqual(
      ["coverUrl", "genres", "igdbId", "platforms", "reason", "releaseYear", "title"].sort()
    );
  });

  it("leaves out titles in the Collection and titles already shown", () => {
    const owned = title(mixed[4].igdbId);
    const result = draw(mixed, [owned, title(100), title(101)], {
      similar: [{ ...owned, similarTo: [mixed[0].igdbId] }],
      shown: [100],
    });

    expect(ids(result)).toEqual([101]);
    expect(ids(draw(mixed, [title(100)], { shown: [100] }))).toEqual([]);
  });

  it("draws from the 30 best-scoring titles only, without repeating one", () => {
    // Title 100 scores highest, then 101, and so on.
    const many = Array.from({ length: 40 }, (_, i) => title(100 + i, { catalogRating: 99 - i / 2 }));

    expect(ids(draw(mixed, [...many].reverse()))).toEqual([100, 101, 102]);
    expect(ids(draw(mixed, many, { random: last }))).toEqual([129, 128, 127]);
  });

  it("makes higher scores more likely", () => {
    // Scores 0.767 and 0.267: the first takes up 74% of the range.
    const pair = [title(100), title(101, { genres: [PUZZLE] })];

    expect(ids(draw(mixed, pair, { random: () => 0.73 }))[0]).toBe(100);
    expect(ids(draw(mixed, pair, { random: () => 0.75 }))[0]).toBe(101);
  });

  it.each([
    ["nothing rated", []],
    ["nothing rated 7 or more", [game("Meh", 6, ADVENTURE)]],
  ])("draws evenly from every highly rated title with %s", (_, games) => {
    const many = Array.from({ length: 40 }, (_, i) => title(100 + i, { catalogRating: 99 - i / 2 }));

    expect(draw(games, many, { random: last })).toMatchObject({
      basedOnTaste: false,
      titles: [139, 138, 137].map((igdbId) => ({ igdbId, reason: "Highly rated in the Catalog" })),
    });
    expect(ids(draw(games, many, { random: () => 0.5 }))[0]).toBe(120);
  });
});
