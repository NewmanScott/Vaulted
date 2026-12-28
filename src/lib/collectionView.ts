import {
  DEFAULT_PAGE_SIZE,
  type CatalogTag,
  type FilterChoices,
  type Game,
  type SortOption,
  type SortOrder,
  type StatusFilter,
} from "../types";

/** What the collection view shows: the query the user has chosen and the page of Games it loaded. */
export interface CollectionViewState {
  search: string;
  sort: SortOption;
  order: SortOrder;
  status: StatusFilter;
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
  | { type: "gameAdded"; status: StatusFilter }
  | { type: "loggedOut" }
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
};

export function collectionViewReducer(state: CollectionViewState, action: CollectionViewAction): CollectionViewState {
  switch (action.type) {
    case "searched":
      return { ...state, search: action.search, page: 1 };
    case "sortedBy":
      return { ...state, sort: action.sort, order: action.order, page: 1 };
    case "filteredByStatus":
      return { ...state, status: action.status, page: 1 };
    case "filteredByPlatform":
      return { ...state, platform: action.platform, page: 1 };
    case "filteredByGenre":
      return { ...state, genre: action.genre, page: 1 };
    case "filtersCleared":
      return { ...state, platform: null, genre: null, page: 1 };
    case "choicesLoaded":
      return { ...state, choices: action.choices };
    case "pageSizeChanged":
      return { ...state, limit: action.limit, page: 1 };
    case "wentToPage":
      return { ...state, page: action.page };
    case "gameAdded":
      return { ...state, status: action.status, platform: null, genre: null, page: 1 };
    case "loggedOut":
      return initialCollectionView;
    case "loadStarted":
      return { ...state, loading: true, error: null };
    case "loaded": {
      // The last Game on the last page may be gone. Going back a page loads again, so it stays loading until then.
      const page = Math.min(state.page, Math.max(1, Math.ceil(action.total / state.limit)));
      return { ...state, loading: page !== state.page, games: action.games, total: action.total, page };
    }
    case "loadFailed":
      return { ...state, loading: false, error: action.error };
    case "errorDismissed":
      return { ...state, error: null };
  }
}
