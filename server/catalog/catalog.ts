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

/** The most ids one `lookup` takes: IGDB returns at most this many titles per request. */
export const MAX_CATALOG_LOOKUP = 500;

/** The external source of game titles that users search when adding a Game. */
export interface Catalog {
  /** Finds titles matching `query`, which the caller has already trimmed and checked is non-empty. */
  search(query: string): Promise<CatalogResult[]>;
  /** Finds titles by Catalog id, at most MAX_CATALOG_LOOKUP at a time, in any order. Ids the Catalog doesn't have are left out. */
  lookup(igdbIds: readonly number[]): Promise<CatalogResult[]>;
}
