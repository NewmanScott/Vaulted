import {
  DEFAULT_PAGE_SIZE,
  type CatalogTag,
  type CollectionQuery,
  type FilterChoices,
  type Game,
  type SortOption,
  type SortOrder,
  type StatusFilter,
} from "../types";
import { queryToUrl, type UrlQuery } from "./collectionUrl";

/** What the collection view shows: the query the user has chosen and the page of Games it loaded. */
export interface CollectionViewState {
  search: string;
  sort: SortOption;
  order: SortOrder;
  status: StatusFilter;
  /** Its name, like the Genre's, is "" when it came from the URL and the choices haven't loaded yet. */
  platform: CatalogTag | null;
  genre: CatalogTag | null;
  /** What Platform and Genre can be set to. */
  choices: FilterChoices;
  page: number;
  limit: number;
  games: Game[];
  total: number;
  loading: boolean;
  error: string | null;
  /** Goes up when a change to the query is a new history entry; any other change belongs to the current one. */
  historyEntry: number;
  /** Whether the last change to the query was typing in the search, so more typing stays in its entry. */
  typing: boolean;
}

export type CollectionViewAction =
  | { type: "searched"; search: string }
  | { type: "sortedBy"; sort: SortOption; order: SortOrder }
  | { type: "filteredByStatus"; status: StatusFilter }
  | { type: "filteredByPlatform"; platform: CatalogTag | null }
  | { type: "filteredByGenre"; genre: CatalogTag | null }
  | { type: "filtersCleared" }
  | { type: "choicesLoaded"; choices: FilterChoices }
  | { type: "pageSizeChanged"; limit: number }
  | { type: "wentToPage"; page: number }
  /** Every Game on this page has been removed, though the server may still hold them. */
  | { type: "pageEmptied" }
  | { type: "gameAdded"; status: StatusFilter }
  /** The URL changed under the view, by Back or Forward. */
  | { type: "restored"; query: UrlQuery }
  | { type: "loggedOut" }
  /** Nobody is signed in, but not by logging out: the session expired, or hasn't started. */
  | { type: "sessionEnded" }
  | { type: "loadStarted" }
  | { type: "loaded"; games: Game[]; total: number }
  | { type: "loadFailed"; error: string }
  | { type: "errorDismissed" };

export const initialCollectionView: CollectionViewState = {
  search: "",
  sort: "addedAt",
  order: "desc",
  status: "all",
  platform: null,
  genre: null,
  choices: { platforms: [], genres: [] },
  page: 1,
  limit: DEFAULT_PAGE_SIZE,
  games: [],
  total: 0,
  loading: false,
  error: null,
  historyEntry: 0,
  typing: false,
};

/** The query the view shows, as the server takes it. */
export function queryOf({ search, sort, order, status, platform, genre, page, limit }: CollectionViewState): CollectionQuery {
  return { search, sort, order, status, platform: platform?.id ?? null, genre: genre?.id ?? null, page, limit };
}

/** Changes the query as the player asked, in a new history entry unless the URL stays the same. */
function changeQuery(state: CollectionViewState, changes: Partial<CollectionViewState>): CollectionViewState {
  const next = { ...state, ...changes };
  if (queryToUrl(queryOf(next)) === queryToUrl(queryOf(state))) return next;
  const typing = changes.search !== undefined;
  return { ...next, typing, historyEntry: typing && state.typing ? state.historyEntry : state.historyEntry + 1 };
}

const tagFor = (id: number | null, choices: CatalogTag[]): CatalogTag | null =>
  id === null ? null : (choices.find((tag) => tag.id === id) ?? { id, name: "" });

/** Names a tag that came from the URL, or drops it when it isn't one of the choices. */
const named = (tag: CatalogTag | null, choices: CatalogTag[]): CatalogTag | null =>
  tag?.name === "" ? (choices.find(({ id }) => id === tag.id) ?? null) : tag;

export function collectionViewReducer(state: CollectionViewState, action: CollectionViewAction): CollectionViewState {
  switch (action.type) {
    case "searched":
      return changeQuery(state, { search: action.search, page: 1 });
    case "sortedBy":
      return changeQuery(state, { sort: action.sort, order: action.order, page: 1 });
    case "filteredByStatus":
      return changeQuery(state, { status: action.status, page: 1 });
    case "filteredByPlatform":
      return changeQuery(state, { platform: action.platform, page: 1 });
    case "filteredByGenre":
      return changeQuery(state, { genre: action.genre, page: 1 });
    case "filtersCleared":
      return changeQuery(state, { platform: null, genre: null, page: 1 });
    case "choicesLoaded":
      return {
        ...state,
        choices: action.choices,
        platform: named(state.platform, action.choices.platforms),
        genre: named(state.genre, action.choices.genres),
      };
    case "pageSizeChanged":
      return changeQuery(state, { limit: action.limit, page: 1 });
    case "wentToPage":
      return changeQuery(state, { page: action.page });
    case "pageEmptied":
      // Changing the page loads it, so it shows as loading until then.
      return state.page === 1 ? state : { ...state, page: state.page - 1, loading: true };
    case "gameAdded":
      return changeQuery(state, { status: action.status, platform: null, genre: null, page: 1 });
    case "restored":
      return {
        ...state,
        ...action.query,
        platform: tagFor(action.query.platform, state.choices.platforms),
        genre: tagFor(action.query.genre, state.choices.genres),
        typing: false,
      };
    case "loggedOut":
      return { ...initialCollectionView, limit: state.limit, historyEntry: state.historyEntry };
    case "sessionEnded": {
      const { choices, games, total, loading, error } = initialCollectionView;
      return { ...state, choices, games, total, loading, error, typing: false };
    }
    case "loadStarted":
      return { ...state, loading: true, error: null };
    case "loaded": {
      // The last Game on the last page may be gone. Going back a page loads again, so it stays loading until then.
      const page = Math.min(state.page, Math.max(1, Math.ceil(action.total / state.limit)));
      return { ...state, loading: page !== state.page, error: null, games: action.games, total: action.total, page };
    }
    case "loadFailed":
      return { ...state, loading: false, error: action.error };
    case "errorDismissed":
      return { ...state, error: null };
  }
}
