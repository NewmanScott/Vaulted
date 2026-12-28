import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import { vaulted, VaultedClientError } from "./vaultedClient";
import { collectionViewReducer, initialCollectionView } from "./collectionView";
import type { CatalogTag, CollectionQuery, SortOption, SortOrder, StatusFilter } from "../types";

const SEARCH_DEBOUNCE_MS = 300;
const LOAD_FAILED = "Your games couldn't be loaded. Try again.";

/**
 * The collection view: the query the user has chosen and the page of Games it loads.
 * Loads while `signedIn`; when it stops being, the view goes back to its initial state.
 */
export function useCollectionView(signedIn: boolean) {
  const [view, dispatch] = useReducer(collectionViewReducer, initialCollectionView);
  const { search, sort, order, status, page, limit } = view;
  const platform = view.platform?.id ?? null;
  const genre = view.genre?.id ?? null;
  const query = useMemo<CollectionQuery>(
    () => ({ search, sort, order, status, platform, genre, page, limit }),
    [search, sort, order, status, platform, genre, page, limit]
  );
  // Callers may hold refresh across renders (an Undo window outlives several), so it reads the query from here.
  const latestQuery = useRef(query);
  latestQuery.current = query;

  // Only the newest load may change the view, so a slow answer to an old query is dropped.
  const latestLoad = useRef(0);

  /** A quiet load keeps the current page on screen until the new one arrives, instead of a spinner. */
  const load = useCallback(async (query: CollectionQuery, { quiet = false } = {}) => {
    const thisLoad = ++latestLoad.current;
    if (!quiet) dispatch({ type: "loadStarted" });
    try {
      const { games, total } = await vaulted.games.list(query);
      if (thisLoad === latestLoad.current) dispatch({ type: "loaded", games, total });
    } catch (err) {
      if (thisLoad !== latestLoad.current) return;
      console.error("Failed to fetch games:", err);
      if (err instanceof VaultedClientError && err.status === 401) {
        // The session expired: the client has already logged the user out.
        dispatch({ type: "loggedOut" });
      } else {
        dispatch({ type: "loadFailed", error: err instanceof VaultedClientError ? err.message : LOAD_FAILED });
      }
    }
  }, []);

  const latestChoices = useRef(0);

  /** Loads the Platforms and Genres to filter by. If it fails, the last ones stay. */
  const loadChoices = useCallback(async () => {
    const thisLoad = ++latestChoices.current;
    try {
      const choices = await vaulted.games.filterChoices();
      if (thisLoad === latestChoices.current) dispatch({ type: "choicesLoaded", choices });
    } catch (err) {
      console.error("Failed to fetch filter choices:", err);
    }
  }, []);

  useEffect(() => {
    if (signedIn) void loadChoices();
  }, [signedIn, loadChoices]);

  useEffect(() => {
    if (!signedIn) {
      latestLoad.current++;
      latestChoices.current++;
      dispatch({ type: "loggedOut" });
      return;
    }
    const timer = setTimeout(() => load(query), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [signedIn, query, load]);

  const actions = useMemo(
    () => ({
      search: (search: string) => dispatch({ type: "searched", search }),
      sortBy: (sort: SortOption, order: SortOrder) => dispatch({ type: "sortedBy", sort, order }),
      filterByStatus: (status: StatusFilter) => dispatch({ type: "filteredByStatus", status }),
      filterByPlatform: (platform: CatalogTag | null) => dispatch({ type: "filteredByPlatform", platform }),
      filterByGenre: (genre: CatalogTag | null) => dispatch({ type: "filteredByGenre", genre }),
      clearFilters: () => dispatch({ type: "filtersCleared" }),
      setPageSize: (limit: number) => dispatch({ type: "pageSizeChanged", limit }),
      goToPage: (page: number) => dispatch({ type: "wentToPage", page }),
      dismissError: () => dispatch({ type: "errorDismissed" }),
    }),
    []
  );

  /**
   * Loads the current query again now, after the Collection changed. Quiet, since the Games on
   * screen are still right apart from the change, and a spinner seconds after an edit is jarring.
   */
  const refresh = useCallback(() => {
    void loadChoices();
    return load(latestQuery.current, { quiet: true });
  }, [load, loadChoices]);

  /**
   * Shows what the user just added: the Status filter it is under, any Platform and Genre, page 1,
   * loaded now. Loads even when the view was already there, since the query alone wouldn't change and nothing else would.
   */
  const showAddedGame = useCallback(
    (status: StatusFilter) => {
      dispatch({ type: "gameAdded", status });
      void loadChoices();
      return load({ ...query, status, platform: null, genre: null, page: 1 });
    },
    [load, loadChoices, query]
  );

  return { view, actions: { ...actions, refresh, showAddedGame } };
}
