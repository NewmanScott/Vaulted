import { describe, expect, it } from "vitest";
import { collectionViewReducer, initialCollectionView, type CollectionViewState } from "./collectionView.ts";
import { queryFromUrl } from "./collectionUrl.ts";
import type { Game } from "../types.ts";

const SWITCH = { id: 130, name: "Nintendo Switch" };
const PUZZLE = { id: 9, name: "Puzzle" };
const DEFAULT_URL_QUERY = queryFromUrl("");

/** The initial view, moved to `page`. */
function onPage(page: number): CollectionViewState {
  return collectionViewReducer(initialCollectionView, { type: "wentToPage", page });
}

describe("collectionViewReducer", () => {
  it("changing the search goes back to page 1", () => {
    const state = collectionViewReducer(onPage(3), { type: "searched", search: "zelda" });

    expect(state.search).toBe("zelda");
    expect(state.page).toBe(1);
  });

  it("changing the sort goes back to page 1", () => {
    const state = collectionViewReducer(onPage(2), { type: "sortedBy", sort: "title", order: "asc" });

    expect(state.sort).toBe("title");
    expect(state.order).toBe("asc");
    expect(state.page).toBe(1);
  });

  it("changing the Status filter goes back to page 1", () => {
    const state = collectionViewReducer(onPage(2), { type: "filteredByStatus", status: "backlog" });

    expect(state.status).toBe("backlog");
    expect(state.page).toBe(1);
  });

  it("changing the Platform or Genre filter goes back to page 1, and they combine", () => {
    let state = collectionViewReducer(onPage(2), { type: "filteredByPlatform", platform: SWITCH });
    expect(state).toMatchObject({ platform: SWITCH, page: 1 });

    state = collectionViewReducer({ ...state, page: 2 }, { type: "filteredByGenre", genre: PUZZLE });
    expect(state).toMatchObject({ platform: SWITCH, genre: PUZZLE, page: 1 });
  });

  it("clearing the filters clears Platform and Genre together, and leaves Status and search", () => {
    const state = collectionViewReducer(
      { ...onPage(2), platform: SWITCH, genre: PUZZLE, status: "backlog", search: "zelda" },
      { type: "filtersCleared" }
    );

    expect(state).toMatchObject({ platform: null, genre: null, status: "backlog", search: "zelda", page: 1 });
  });

  it("goes to the last page, still loading, when the page it was on no longer exists", () => {
    const state = collectionViewReducer(onPage(3), { type: "loaded", games: [], total: 13 });

    expect(state).toMatchObject({ page: 2, loading: true });
  });

  it("changing the page size goes back to page 1", () => {
    const state = collectionViewReducer(onPage(2), { type: "pageSizeChanged", limit: 50 });

    expect(state.limit).toBe(50);
    expect(state.page).toBe(1);
  });

  it("moving between pages keeps the page and the query", () => {
    let state = collectionViewReducer(initialCollectionView, { type: "searched", search: "mario" });
    state = collectionViewReducer(state, { type: "sortedBy", sort: "rating", order: "desc" });
    state = collectionViewReducer(state, { type: "filteredByStatus", status: "complete" });
    state = collectionViewReducer(state, { type: "wentToPage", page: 3 });
    state = collectionViewReducer(state, { type: "wentToPage", page: 2 });

    expect(state).toMatchObject({ search: "mario", sort: "rating", order: "desc", status: "complete", page: 2 });
  });

  it("logging out resets everything in the view but the page size", () => {
    let state = collectionViewReducer(initialCollectionView, { type: "searched", search: "mario" });
    state = collectionViewReducer(state, { type: "sortedBy", sort: "title", order: "asc" });
    state = collectionViewReducer(state, { type: "filteredByStatus", status: "dropped" });
    state = collectionViewReducer(state, { type: "pageSizeChanged", limit: 100 });
    state = collectionViewReducer(state, { type: "filteredByPlatform", platform: SWITCH });
    state = collectionViewReducer(state, { type: "filteredByGenre", genre: PUZZLE });
    state = collectionViewReducer(state, { type: "choicesLoaded", choices: { platforms: [SWITCH], genres: [PUZZLE] } });
    state = collectionViewReducer(state, { type: "wentToPage", page: 4 });

    state = collectionViewReducer(state, { type: "loggedOut" });

    expect(state).toEqual({
      search: "",
      sort: "addedAt",
      order: "desc",
      status: "all",
      platform: null,
      genre: null,
      choices: { platforms: [], genres: [] },
      page: 1,
      limit: 100,
      games: [],
      total: 0,
      loading: false,
      error: null,
      historyEntry: state.historyEntry,
      typing: false,
    });
  });

  it("an ended session drops the Games but keeps the query", () => {
    let state = collectionViewReducer(initialCollectionView, { type: "searched", search: "mario" });
    state = collectionViewReducer(state, { type: "pageSizeChanged", limit: 50 });
    state = collectionViewReducer(state, { type: "wentToPage", page: 2 });
    state = collectionViewReducer(state, { type: "loaded", games: [game("Mario")], total: 60 });

    state = collectionViewReducer(state, { type: "sessionEnded" });

    expect(state).toMatchObject({ search: "mario", limit: 50, page: 2, games: [], total: 0, loading: false });
  });

  it("each change of the query is a new history entry, and choosing what is already chosen is not", () => {
    const entries = [initialCollectionView.historyEntry];
    let state = initialCollectionView;
    for (const action of [
      { type: "filteredByStatus", status: "backlog" },
      { type: "sortedBy", sort: "title", order: "asc" },
      { type: "filteredByPlatform", platform: SWITCH },
      { type: "wentToPage", page: 2 },
      { type: "gameAdded", status: "playing" },
    ] as const) {
      state = collectionViewReducer(state, action);
      entries.push(state.historyEntry);
    }
    expect(new Set(entries).size).toBe(6);

    expect(collectionViewReducer(state, { type: "filteredByStatus", status: "playing" }).historyEntry).toBe(state.historyEntry);
  });

  it("typing a search is one history entry until something else changes", () => {
    const first = collectionViewReducer(initialCollectionView, { type: "searched", search: "z" });
    const second = collectionViewReducer(first, { type: "searched", search: "ze" });
    expect(first.historyEntry).not.toBe(initialCollectionView.historyEntry);
    expect(second.historyEntry).toBe(first.historyEntry);

    const filtered = collectionViewReducer(second, { type: "filteredByStatus", status: "backlog" });
    const third = collectionViewReducer(filtered, { type: "searched", search: "zel" });
    expect(third.historyEntry).not.toBe(filtered.historyEntry);
  });

  it("going Back restores that query, and typing after it is a new history entry", () => {
    const typed = collectionViewReducer(initialCollectionView, { type: "searched", search: "z" });
    const restored = collectionViewReducer(
      { ...typed, limit: 50, choices: { platforms: [SWITCH], genres: [PUZZLE] } },
      { type: "restored", query: { ...DEFAULT_URL_QUERY, status: "backlog", platform: 130, page: 2 } }
    );

    expect(restored).toMatchObject({ search: "", status: "backlog", platform: SWITCH, page: 2, limit: 50 });
    expect(restored.historyEntry).toBe(typed.historyEntry);
    expect(collectionViewReducer(restored, { type: "searched", search: "z" }).historyEntry).not.toBe(restored.historyEntry);
  });

  it("names a restored Platform and Genre once the choices load, and drops one that isn't a choice", () => {
    const restored = collectionViewReducer(initialCollectionView, {
      type: "restored",
      query: { ...DEFAULT_URL_QUERY, platform: 130, genre: 404, page: 2 },
    });
    expect(restored).toMatchObject({ platform: { id: 130 }, genre: { id: 404 } });

    const state = collectionViewReducer(restored, {
      type: "choicesLoaded",
      choices: { platforms: [SWITCH], genres: [PUZZLE] },
    });
    expect(state).toMatchObject({ platform: SWITCH, genre: null, page: 2 });
    expect(state.historyEntry).toBe(restored.historyEntry);
  });

  it("keeps a chosen Platform its last Game has left", () => {
    let state = collectionViewReducer(initialCollectionView, { type: "filteredByPlatform", platform: SWITCH });
    state = collectionViewReducer(state, { type: "choicesLoaded", choices: { platforms: [], genres: [] } });

    expect(state.platform).toEqual(SWITCH);
  });

  it("correcting the page stays in the same history entry", () => {
    const state = onPage(3);

    expect(collectionViewReducer(state, { type: "loaded", games: [], total: 13 }).historyEntry).toBe(state.historyEntry);
    const emptied = collectionViewReducer(state, { type: "pageEmptied" });
    expect(emptied).toMatchObject({ page: 2, loading: true, historyEntry: state.historyEntry });
    expect(collectionViewReducer(onPage(1), { type: "pageEmptied" })).toMatchObject({ page: 1, loading: false });
  });

  it("adding a Game switches to that Game's Status filter on page 1, without Platform or Genre", () => {
    let state = collectionViewReducer(initialCollectionView, { type: "filteredByStatus", status: "complete" });
    state = collectionViewReducer(state, { type: "filteredByPlatform", platform: SWITCH });
    state = collectionViewReducer(state, { type: "filteredByGenre", genre: PUZZLE });
    state = collectionViewReducer(state, { type: "wentToPage", page: 3 });

    state = collectionViewReducer(state, { type: "gameAdded", status: "backlog" });

    expect(state).toMatchObject({ status: "backlog", platform: null, genre: null, page: 1 });
  });

  it("a load shows loading, clears the last error, and its Games replace the old ones", () => {
    let state = collectionViewReducer(initialCollectionView, { type: "loadFailed", error: "Offline" });
    state = collectionViewReducer(state, { type: "loadStarted" });

    expect(state).toMatchObject({ loading: true, error: null });

    state = collectionViewReducer(state, { type: "loaded", games: [game("Celeste")], total: 12 });

    expect(state.loading).toBe(false);
    expect(state.games.map((g) => g.title)).toEqual(["Celeste"]);
    expect(state.total).toBe(12);
  });

  it("dismissing the error clears it and keeps the Games", () => {
    let state = collectionViewReducer(initialCollectionView, { type: "loaded", games: [game("Hades")], total: 1 });
    state = collectionViewReducer(state, { type: "loadFailed", error: "Offline" });

    state = collectionViewReducer(state, { type: "errorDismissed" });

    expect(state.error).toBeNull();
    expect(state.games.map((g) => g.title)).toEqual(["Hades"]);
  });
});

function game(title: string): Game {
  return {
    _id: title,
    igdbId: 1,
    title,
    coverUrl: null,
    rating: null,
    notes: "",
    status: "playing",
    startedOn: null,
    finishedOn: null,
    releaseYear: null,
    genres: [],
    availablePlatforms: [],
    platformId: null,
    addedAt: "2026-01-01T00:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}
