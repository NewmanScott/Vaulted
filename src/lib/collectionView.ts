import { DEFAULT_PAGE_SIZE, type Game, type GameStatus, type SortOption, type SortOrder, type StatusFilter } from "../types";

/** What the collection view shows: the query the user has chosen and the page of Games it loaded. */
export interface CollectionViewState {
  search: string;
  sort: SortOption;
  order: SortOrder;
  status: StatusFilter;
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
  | { type: "pageSizeChanged"; limit: number }
  | { type: "wentToPage"; page: number }
  | { type: "gameAdded"; status: GameStatus }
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
    case "pageSizeChanged":
      return { ...state, limit: action.limit, page: 1 };
    case "wentToPage":
      return { ...state, page: action.page };
    case "gameAdded":
      return { ...state, status: action.status, page: 1 };
    case "loggedOut":
      return initialCollectionView;
    case "loadStarted":
      return { ...state, loading: true, error: null };
    case "loaded":
      return { ...state, loading: false, games: action.games, total: action.total };
    case "loadFailed":
      return { ...state, loading: false, error: action.error };
    case "errorDismissed":
      return { ...state, error: null };
  }
}
