/** A title found in the Catalog, before any user adds it to their Collection as a Game. */
export interface CatalogResult {
  /** The Catalog's id for the title. Named for IGDB to match the API's wire format and the stored Game. */
  igdbId: number;
  title: string;
  coverUrl: string | null;
  releaseYear: number | null;
}

/** The external source of game titles that users search when adding a Game. */
export interface Catalog {
  /** Finds titles matching `query`, which the caller has already trimmed and checked is non-empty. */
  search(query: string): Promise<CatalogResult[]>;
}
