import { describe, expect, it } from "vitest";
import { collectionViewReducer, initialCollectionView, type CollectionViewState } from "./collectionView.ts";
import type { Game } from "../types.ts";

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

  it("changing the page size goes back to page 1", () => {
    const state = collectionViewReducer(onPage(2), { type: "pageSizeChanged", limit: 48 });

    expect(state.limit).toBe(48);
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

  it("logging out resets the view to its initial state", () => {
    let state = collectionViewReducer(initialCollectionView, { type: "searched", search: "mario" });
    state = collectionViewReducer(state, { type: "sortedBy", sort: "title", order: "asc" });
    state = collectionViewReducer(state, { type: "filteredByStatus", status: "dropped" });
    state = collectionViewReducer(state, { type: "pageSizeChanged", limit: 96 });
    state = collectionViewReducer(state, { type: "wentToPage", page: 4 });

    state = collectionViewReducer(state, { type: "loggedOut" });

    expect(state).toEqual({
      search: "",
      sort: "addedAt",
      order: "desc",
      status: "all",
      page: 1,
      limit: 12,
      games: [],
      total: 0,
      loading: false,
      error: null,
    });
  });

  it("adding a Game switches to that Game's Status filter on page 1", () => {
    let state = collectionViewReducer(initialCollectionView, { type: "filteredByStatus", status: "complete" });
    state = collectionViewReducer(state, { type: "wentToPage", page: 3 });

    state = collectionViewReducer(state, { type: "gameAdded", status: "backlog" });

    expect(state.status).toBe("backlog");
    expect(state.page).toBe(1);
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
