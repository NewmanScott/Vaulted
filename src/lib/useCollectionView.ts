import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef } from "react";
import { vaulted, VaultedClientError } from "./vaultedClient";
import { collectionViewReducer, initialCollectionView, queryOf } from "./collectionView";
import { queryFromUrl, queryToUrl } from "./collectionUrl";
import { openPage } from "./pageUrl";
import { savedPageSize, savePageSize } from "./savedChoices";
import type { CatalogTag, CollectionQuery, SortOption, SortOrder, StatusFilter } from "../types";

const SEARCH_DEBOUNCE_MS = 300;
const LOAD_FAILED = "Your games couldn't be loaded. Try again.";

/**
 * The collection view: the query the user has chosen and the page of Games it loads.
 * The query starts from the URL and stays in step with it, Back and Forward included.
 * On any other page the URL isn't this view's: the view is kept, ready to go back to.
 * The page size isn't in the URL: it starts from the one saved in the browser.
 * Loads while `signedIn`; when it stops being, the Games go but the query stays until `loggedOut`.
 */
export function useCollectionView(signedIn: boolean) {
  const [view, dispatch] = useReducer(collectionViewReducer, initialCollectionView, (initial) =>
    collectionViewReducer({ ...initial, limit: savedPageSize() }, { type: "restored", query: queryFromUrl(openPage() === "collection" ? window.location.search : "") })
  );
  const { search, sort, order, status, page, limit, historyEntry } = view;
  const platform = view.platform?.id ?? null;
  const genre = view.genre?.id ?? null;
  const query = useMemo<CollectionQuery>(
    () => queryOf(view),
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
    // The query may have changed with its own load still to begin. Its page can't be checked against this total.
    const isCurrent = () =>
      thisLoad === latestLoad.current && JSON.stringify(query) === JSON.stringify(latestQuery.current);
    if (!quiet) dispatch({ type: "loadStarted" });
    try {
      const { games, total } = await vaulted.games.list(query);
      if (isCurrent()) dispatch({ type: "loaded", games, total });
    } catch (err) {
      if (!isCurrent()) return;
      console.error("Failed to fetch games:", err);
      if (err instanceof VaultedClientError && err.status === 401) {
        // The session expired: the client has already logged the user out.
        dispatch({ type: "sessionEnded" });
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

  // The first load waits out the search debounce. Loading shows from before the first paint, or the Collection would look empty.
  useLayoutEffect(() => {
    if (signedIn) dispatch({ type: "loadStarted" });
  }, [signedIn]);

  useEffect(() => {
    if (signedIn) void loadChoices();
  }, [signedIn, loadChoices]);

  useEffect(() => {
    if (!signedIn) {
      latestLoad.current++;
      latestChoices.current++;
      dispatch({ type: "sessionEnded" });
      return;
    }
    const timer = setTimeout(() => load(query), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [signedIn, query, load]);

  const url = queryToUrl(query);
  const writtenEntry = useRef(historyEntry);
  useEffect(() => {
    const isNewEntry = historyEntry !== writtenEntry.current;
    writtenEntry.current = historyEntry;
    if (openPage() !== "collection" || url === window.location.search) return;
    const address = window.location.pathname + url + window.location.hash;
    try {
      if (isNewEntry) window.history.pushState(null, "", address);
      else window.history.replaceState(null, "", address);
    } catch (err) {
      // Safari throws after about 100 changes in a few seconds. The next change catches the URL up.
      console.error("Failed to update the URL:", err);
    }
  }, [url, historyEntry]);

  useEffect(() => {
    const onPopState = () => {
      if (openPage() !== "collection") return;
      dispatch({ type: "restored", query: queryFromUrl(window.location.search) });
      // Names a Platform or Genre no longer among the choices, or drops it.
      if (signedIn) void loadChoices();
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [signedIn, loadChoices]);

  const actions = useMemo(
    () => ({
      search: (search: string) => dispatch({ type: "searched", search }),
      sortBy: (sort: SortOption, order: SortOrder) => dispatch({ type: "sortedBy", sort, order }),
      filterByStatus: (status: StatusFilter) => dispatch({ type: "filteredByStatus", status }),
      filterByPlatform: (platform: CatalogTag | null) => dispatch({ type: "filteredByPlatform", platform }),
      filterByGenre: (genre: CatalogTag | null) => dispatch({ type: "filteredByGenre", genre }),
      clearFilters: () => dispatch({ type: "filtersCleared" }),
      setPageSize: (limit: number) => {
        savePageSize(limit);
        dispatch({ type: "pageSizeChanged", limit });
      },
      goToPage: (page: number) => dispatch({ type: "wentToPage", page }),
      pageEmptied: () => dispatch({ type: "pageEmptied" }),
      loggedOut: () => dispatch({ type: "loggedOut" }),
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
      // The latest query, since an Add can be answered long after the render it began in.
      return load({ ...latestQuery.current, status, platform: null, genre: null, page: 1 });
    },
    [load, loadChoices]
  );

  return { view, actions: { ...actions, refresh, showAddedGame } };
}
