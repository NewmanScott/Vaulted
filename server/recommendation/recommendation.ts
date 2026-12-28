import { isRated } from "../../src/lib/rating.ts";
import type { CatalogTag, Recommendations } from "../../src/types.ts";
import type { Catalog, RatedTitle, SimilarTitle } from "../catalog/catalog.ts";

/** How many titles show at a time. */
const TITLES_SHOWN = 3;
/** They are drawn from this many of the best-scoring candidates. */
const DRAW_POOL_SIZE = 30;

/** From this many rated Games, Ratings are compared with the player's own average. */
const MIN_RATED_FOR_AVERAGE = 5;
/** A Game rated at least this is one the player likes. */
const LIKED_RATING = 7;
/** Until there is an average to compare with, liking is measured from here. */
const NEUTRAL_RATING = 6;
/** Stops one lucky 10 from deciding a Genre. */
const GENRE_DAMPING = 3;
const MAX_LIKED_GENRES = 3;
const MAX_FAVOURITES = 5;

const GENRE_WEIGHT = 0.5;
const CATALOG_RATING_WEIGHT = 0.3;
const SIMILARITY_WEIGHT = 0.2;

/** A Catalog rating counts as if this many more people had given the average one. */
const RATING_COUNT_DAMPING = 50;
const AVERAGE_CATALOG_RATING = 70;

/** What a player's taste is worked out from. */
export interface TasteGame {
  igdbId: number;
  title: string;
  rating: number | null;
  genres: CatalogTag[];
}

export interface Taste {
  /** Above zero is liked, below is disliked. A Genre with no counted Game isn't here. */
  byGenre: Map<number, number>;
  /** Catalog ids of the Genres liked most, best first. */
  likedGenreIds: number[];
  /** The highest-rated Games the player likes, best first. */
  favourites: (TasteGame & { rating: number })[];
}

export function tasteFrom(games: readonly TasteGame[]): Taste {
  const rated = games.filter((game): game is TasteGame & { rating: number } => isRated(game.rating));
  const liked = rated.filter(({ rating }) => rating >= LIKED_RATING);

  const comparable = rated.length >= MIN_RATED_FOR_AVERAGE && new Set(rated.map(({ rating }) => rating)).size > 1;
  const counted = comparable ? rated : liked;
  const neutral = comparable ? rated.reduce((sum, { rating }) => sum + rating, 0) / rated.length : NEUTRAL_RATING;

  const totals = new Map<number, { sum: number; count: number }>();
  for (const { rating, genres } of counted) {
    for (const { id } of genres) {
      const { sum, count } = totals.get(id) ?? { sum: 0, count: 0 };
      totals.set(id, { sum: sum + rating - neutral, count: count + 1 });
    }
  }
  const byGenre = new Map([...totals].map(([id, { sum, count }]) => [id, sum / (count + GENRE_DAMPING)]));

  return {
    byGenre,
    likedGenreIds: [...byGenre]
      .filter(([, value]) => value > 0)
      .sort(([, a], [, b]) => b - a)
      .slice(0, MAX_LIKED_GENRES)
      .map(([id]) => id),
    favourites: liked.sort((a, b) => b.rating - a.rating).slice(0, MAX_FAVOURITES),
  };
}

/** From 0 to 1. `similarRating` is the highest Rating among the liked Games the title is similar to, or 0. */
export function scoreOf(
  { genres, catalogRating, ratingCount }: Pick<RatedTitle, "genres" | "catalogRating" | "ratingCount">,
  similarRating: number,
  { byGenre }: Taste
): number {
  const strongest = Math.max(0, ...[...byGenre.values()].map(Math.abs));
  const average = genres.reduce((sum, { id }) => sum + (byGenre.get(id) ?? 0), 0) / (genres.length || 1);
  // From -strongest to strongest, onto 0 to 1.
  const genreFit = strongest ? (average / strongest + 1) / 2 : 0.5;

  const damped =
    ((catalogRating ?? 0) * ratingCount + AVERAGE_CATALOG_RATING * RATING_COUNT_DAMPING) /
    (ratingCount + RATING_COUNT_DAMPING);

  return (
    GENRE_WEIGHT * genreFit + CATALOG_RATING_WEIGHT * (damped / 100) + SIMILARITY_WEIGHT * (similarRating / 10)
  );
}

/** Draws up to `count` of these at random, each as likely as its weight. */
function drawWeighted<T extends { weight: number }>(items: readonly T[], count: number, random: () => number): T[] {
  const left = [...items];
  const drawn: T[] = [];
  while (drawn.length < count && left.length > 0) {
    let point = random() * left.reduce((sum, { weight }) => sum + weight, 0);
    const index = left.findIndex(({ weight }) => (point -= weight) < 0);
    // Rounding can leave the point just past the end.
    drawn.push(...left.splice(index, 1));
  }
  return drawn;
}

/**
 * Picks the titles to show from what the Catalog found for this taste. With nothing liked,
 * `highlyRated` holds titles of any Genre, and each is as likely as the next.
 */
export function recommend({
  games,
  taste,
  highlyRated,
  similar,
  shown,
  random,
}: {
  /** The whole Collection: none of its titles is recommended. */
  games: readonly TasteGame[];
  taste: Taste;
  highlyRated: readonly RatedTitle[];
  similar: readonly SimilarTitle[];
  /** Catalog ids the player has already been shown. */
  shown: readonly number[];
  /** As Math.random. */
  random: () => number;
}): Recommendations {
  const excluded = new Set([...shown, ...games.map(({ igdbId }) => igdbId)]);
  const basedOnTaste = taste.likedGenreIds.length > 0 || taste.favourites.length > 0;
  const similarTo = new Map(similar.map((title) => [title.igdbId, title.similarTo]));

  // By id, since a title can be both.
  const candidates = [...new Map([...highlyRated, ...similar].map((title) => [title.igdbId, title])).values()]
    .filter(({ igdbId }) => !excluded.has(igdbId))
    .map((title) => {
      // Favourites are best first, so this is the highest-rated one.
      const favourite = taste.favourites.find(({ igdbId }) => similarTo.get(title.igdbId)?.includes(igdbId));
      return { title, favourite, weight: basedOnTaste ? scoreOf(title, favourite?.rating ?? 0, taste) : 1 };
    });

  const pool = basedOnTaste
    ? candidates.sort((a, b) => b.weight - a.weight).slice(0, DRAW_POOL_SIZE)
    : candidates;

  return {
    basedOnTaste,
    titles: drawWeighted(pool, TITLES_SHOWN, random).map(({ title, favourite }) => {
      const { igdbId, title: name, coverUrl, releaseYear, genres, platforms } = title;
      const tasteFor = (genre: CatalogTag) => taste.byGenre.get(genre.id) ?? 0;
      const [topGenre] = [...genres].sort((a, b) => tasteFor(b) - tasteFor(a));
      let reason = "Highly rated in the Catalog";
      if (favourite) reason = `Because you rated ${favourite.title} ${favourite.rating}`;
      else if (basedOnTaste && topGenre) reason = `Because you rate ${topGenre.name} highly`;
      return { igdbId, title: name, coverUrl, releaseYear, genres, platforms, reason };
    }),
  };
}

/** Asks the Catalog for titles that fit this Collection, and picks the ones to show. */
export async function recommendFrom(
  catalog: Catalog,
  games: readonly TasteGame[],
  shown: readonly number[]
): Promise<Recommendations> {
  const taste = tasteFrom(games);
  const { likedGenreIds, favourites } = taste;
  const [highlyRated, similar] = await Promise.all([
    // With no Genre to ask for, the favourites decide alone; without those either, any Genre will do.
    likedGenreIds.length > 0 || favourites.length === 0 ? catalog.highlyRated(likedGenreIds) : [],
    catalog.similarTo(favourites.map(({ igdbId }) => igdbId)),
  ]);
  return recommend({ games, taste, highlyRated, similar, shown, random: Math.random });
}
