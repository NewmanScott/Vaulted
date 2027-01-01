import type { CatalogTag } from "../../src/types.ts";

/** A title found in the Catalog, before any user adds it to their Collection as a Game. */
export interface CatalogResult {
  /** The Catalog's id for the title. Named for IGDB to match the API's wire format and the stored Game. */
  igdbId: number;
  title: string;
  coverUrl: string | null;
  releaseYear: number | null;
  /** Empty when the Catalog lists none. */
  genres: CatalogTag[];
  /** Every platform the title was released on; empty when the Catalog lists none. */
  platforms: CatalogTag[];
}

/** Everything a title's own page shows. */
export interface TitleDetails extends CatalogResult {
  /**
   * When it was first released, as far as the Catalog knows: a day (2015-05-19), a month (2015-05) or a
   * quarter (2015-Q2). Null when it knows no more than `releaseYear` says.
   */
  releaseDate: string | null;
  /** The names of its developers, each once; empty when the Catalog lists none. */
  developers: string[];
  /** The names of its publishers, each once; empty when the Catalog lists none. */
  publishers: string[];
  /** What the title is, in plain text; null when the Catalog has none. */
  summary: string | null;
  /** The URLs of its first screenshots, in the Catalog's order, MAX_SCREENSHOTS at most; empty when it has none. */
  screenshots: string[];
}

/** A title with what the Catalog's own users and critics make of it. */
export interface RatedTitle extends CatalogResult {
  /** From 0 to 100, or null when nobody has rated it. */
  catalogRating: number | null;
  ratingCount: number;
}

export interface SimilarTitle extends RatedTitle {
  /** Which of the ids asked about it is similar to. */
  similarTo: number[];
}

/** A highly rated title has at least this Catalog rating, out of 100, from at least this many ratings. */
export const HIGH_CATALOG_RATING = 75;
export const MIN_CATALOG_RATINGS = 50;

/** The most screenshots a title's page shows. */
export const MAX_SCREENSHOTS = 6;
/** The most similar titles a title's page shows. */
export const MAX_SIMILAR_TITLES = 6;

/** The external source of game titles that users search when adding a Game. */
export interface Catalog {
  /** Finds titles matching `query`, which the caller has already trimmed and checked is non-empty. */
  search(query: string): Promise<CatalogResult[]>;
  /** Finds titles by Catalog id, at most MAX_CATALOG_LOOKUP at a time, in any order. Ids the Catalog doesn't have are left out. */
  lookup(igdbIds: readonly number[]): Promise<CatalogResult[]>;
  /** One title with everything its page shows, or null when the Catalog doesn't have it. */
  details(igdbId: number): Promise<TitleDetails | null>;
  /** The highest-rated titles, best first: in any of these Genres, or in every Genre when none is given. */
  highlyRated(genreIds?: readonly number[]): Promise<RatedTitle[]>;
  /** Titles the Catalog lists as similar to any of these, each once, in any order. */
  similarTo(igdbIds: readonly number[]): Promise<SimilarTitle[]>;
}

/** A Catalog id is a positive whole number. */
export function isCatalogId(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) > 0;
}
