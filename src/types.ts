export const NOTES_MAX_LENGTH = 500;
export const RATING_MIN = 0;
export const RATING_MAX = 10;

/** The most Catalog ids one lookup takes, and the most Games one import request does: IGDB answers at most this many titles at once. */
export const MAX_CATALOG_LOOKUP = 500;
/** The most Catalog ids one check of the Collection takes. More than any one Catalog search answers. */
export const MAX_STATUS_LOOKUP = 100;

export const GAME_STATUSES = ["playing", "complete", "backlog", "dropped"] as const;
export type GameStatus = (typeof GAME_STATUSES)[number];
export type StatusFilter = "all" | GameStatus;

/** Calendar days in the player's own time zone, as YYYY-MM-DD, or null when not known. */
export interface GameDates {
  startedOn: string | null;
  finishedOn: string | null;
}

/** A Genre or platform as the Catalog lists it, with the Catalog's own id. */
export interface CatalogTag {
  id: number;
  name: string;
}

export interface Game extends GameDates {
  _id: string;
  igdbId: number;
  title: string;
  coverUrl: string | null;
  rating: number | null;
  notes: string;
  status: GameStatus;
  releaseYear: number | null;
  genres: CatalogTag[];
  /** The platforms the title was released on; empty when none are known. */
  availablePlatforms: CatalogTag[];
  /** The Catalog id of the Platform the player plays it on, one of the available ones, or null. */
  platformId: number | null;
  addedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface IGDBGame {
  igdbId: number;
  title: string;
  coverUrl: string | null;
  releaseYear: number | null;
  genres: CatalogTag[];
  platforms: CatalogTag[];
  status?: GameStatus;
}

/** Everything a title's own page shows of it. */
export interface TitleDetails extends IGDBGame {
  /** A day (2015-05-19), month (2015-05) or quarter (2015-Q2); null when only the year is known, or nothing. */
  releaseDate: string | null;
  /** Empty when the Catalog lists none. */
  developers: string[];
  /** Empty when the Catalog lists none. */
  publishers: string[];
  /** Null when the Catalog has none. */
  summary: string | null;
  /** URLs in the Catalog's order, six at most. Empty when the Catalog has none. */
  screenshots: string[];
}

/** A title as a cover and name to open its page by. */
export type TitlePreview = Pick<IGDBGame, "igdbId" | "title" | "coverUrl">;

export interface User {
  id: string;
  username: string;
}

export interface UserProfile {
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  dateOfBirth: string;
}

export type ViewMode = "grid" | "list";
export const SORT_OPTIONS = ["addedAt", "rating", "title"] as const;
export type SortOption = (typeof SORT_OPTIONS)[number];
export const SORT_ORDERS = ["asc", "desc"] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];
/** Each fills complete rows of the five covers a wide screen shows. The first is the default. */
export const PAGE_SIZES = [10, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = PAGE_SIZES[0];

/** The Games on one Platform or in one Genre. */
export interface BreakdownRow {
  /** The Catalog id, or null for the Games with none set. */
  id: number | null;
  name: string;
  count: number;
  /** How many of them are rated. */
  ratedCount: number;
  /** Null when none of them is rated. */
  averageRating: number | null;
}

/** What happened in one month where the player is. */
export interface MonthCounts {
  /** As YYYY-MM. */
  month: string;
  /** Games added in it. */
  added: number;
  /** Complete Games whose Finished date is in it. */
  finished: number;
}

/** The Games released in one decade. */
export interface DecadeCount {
  /** Its first year, such as 1990. */
  decade: number;
  count: number;
}

/** A Backlog Game, and since when it has been in the Collection. */
export interface WaitingGame {
  igdbId: number;
  title: string;
  coverUrl: string | null;
  /** Null for a Game saved long ago without one. */
  addedAt: string | null;
}

export interface CollectionStats {
  totalGames: number;
  byStatus: Record<GameStatus, number>;
  /** Complete out of Complete and Dropped together, as a whole percentage. Null when there are neither. */
  completionRate: number | null;
  ratedCount: number;
  unratedCount: number;
  averageRating: number | null;
  /** How many Games have each Rating, from 0 to 10. */
  byRating: number[];
  topRated: { title: string; rating: number } | null;
  bottomRated: { title: string; rating: number } | null;
  /** Most Games first, then by name, with Not set last if any Game has none. */
  byPlatform: BreakdownRow[];
  /** In the same order. A Game with several Genres counts once in each. */
  byGenre: BreakdownRow[];
  /** The last 12 months, oldest first and ending with this one. */
  byMonth: MonthCounts[];
  /** Complete Games whose Finished date is in the current year, where the player is. */
  finishedThisYear: number;
  /** Complete Games with no Finished date, which no month counts as finished. */
  undatedCount: number;
  /** Every decade from the oldest Game's to the newest's, with 0 for those between without one. */
  byDecade: DecadeCount[];
  /** Games with no release year, which no decade counts. */
  noReleaseYearCount: number;
  /** Up to three Backlog Games, earliest added first. */
  waitingLongest: WaitingGame[];
}

/** What every player has made of one Catalog title. Totals only: it must never say, or let anyone work out, who. */
export interface TitleTotals {
  /** How many players have the title in their Collection. */
  playerCount: number;
  byStatus: Record<GameStatus, number>;
  ratedCount: number;
  /** Null until enough players have rated the title that it gives no single Rating away. */
  averageRating: number | null;
}

/** How long one Complete Game took, from Started to Finished. */
export interface TimedGame {
  igdbId: number;
  title: string;
  days: number;
}

/** One year of the Complete Games finished in it. */
export interface YearSummary {
  /** The four digits a Finished date begins with. */
  year: string;
  total: number;
  /** Twelve counts, January first. */
  byMonth: number[];
  /** Up to five highest-rated Games, best first. */
  topRated: { title: string; rating: number }[];
  /** From Started to Finished; null when no Game has both dates. */
  averageDays: number | null;
  /** Null when no Game has both dates. */
  fastest: TimedGame | null;
  /** Null unless at least two Games have both dates, so it is never the fastest too. */
  slowest: TimedGame | null;
}

export interface YearInReview {
  /** Every year with a finished Game, newest first. */
  years: YearSummary[];
  /** Complete Games with no Finished date, which no year counts. */
  undatedCount: number;
}

/** Random picks any Backlog Game; longest goes through them from the earliest added. */
export type SuggestionMode = "random" | "longest";

/** A Backlog Game to play next. */
export interface Suggestion {
  /** Null when there is no Game to suggest. */
  game: Game | null;
  /** Whether there is a different Game to suggest. */
  hasAnother: boolean;
}

/** A Catalog title outside the Collection, offered to the player to add. */
export interface Recommendation extends IGDBGame {
  /** Why it was picked, ready to show the player. */
  reason: string;
}

export interface Recommendations {
  /** Three, or as many as are left; empty when the player has been shown every one. */
  titles: Recommendation[];
  /** False when the player likes nothing yet, so the titles are only highly rated ones. */
  basedOnTaste: boolean;
}

/** What the list endpoint answers: one page of a Collection. */
export interface GamePage {
  games: Game[];
  total: number;
  pages: number;
  currentPage: number;
}

export interface CollectionQuery {
  page: number;
  search: string;
  sort: SortOption;
  order: SortOrder;
  limit: number;
  status: StatusFilter;
  /** The Catalog id of the Platform the player chose for the Game, or null for any. */
  platform: number | null;
  /** The Catalog id of one of the Game's Genres, or null for any. */
  genre: number | null;
}

/** The Platforms and Genres in use in one Collection, by name. */
export interface FilterChoices {
  platforms: CatalogTag[];
  genres: CatalogTag[];
}

/** A Catalog result the user chose to add, with the Status they picked. */
export interface NewGame {
  igdbId: number;
  title: string;
  coverUrl: string | null;
  releaseYear: number | null;
  genres: CatalogTag[];
  /** Every platform the title was released on. */
  platforms: CatalogTag[];
  status: GameStatus;
}

/** A Catalog title already in the Collection, and its Status there. */
export interface CollectionStatus {
  igdbId: number;
  status: GameStatus;
}

/** One Game to import. The server takes its title, cover, release year, Genres and available platforms from the Catalog. */
export interface ImportedGame extends GameDates {
  igdbId: number;
  status: GameStatus;
  rating: number | null;
  notes: string;
  /** Left out, a title with one available platform gets it. */
  platformId?: number | null;
  /** A UTC ISO timestamp; left out, now. */
  addedAt?: string;
}

/** What became of one Game sent to be imported: skipped means it was already in the Collection. */
export interface ImportResult {
  igdbId: number | null;
  outcome: "added" | "skipped" | "failed";
  /** Why it failed, ready to show the user. */
  error?: string;
}

export type GameChanges = Partial<Pick<Game, "rating" | "notes" | "status" | "platformId" | keyof GameDates>>;

/** The signed-in user, as the server describes them. */
export interface Account extends UserProfile {
  id: string;
}

/** What logging in or registering answers. */
export interface AuthSession {
  token: string;
  user: Account;
}
