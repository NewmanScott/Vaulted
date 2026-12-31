import { useSyncExternalStore, type MouseEvent } from "react";
import { wholeNumber } from "./collectionUrl";

export const titlePath = (igdbId: number) => `/titles/${igdbId}`;

/** The Catalog id a title page's path names: 0, which no title has, when it is malformed, and null on any other path. */
export function titleIdFromPath(pathname: string): number | null {
  const match = /^\/titles\/([^/]*)\/?$/.exec(pathname);
  return match && (wholeNumber(match[1]) ?? 0);
}

/** The title whose page is open now, or null on the Collection. */
export const openTitleId = () => titleIdFromPath(window.location.pathname);

function onPopState(changed: () => void) {
  window.addEventListener("popstate", changed);
  return () => window.removeEventListener("popstate", changed);
}

export const useOpenTitleId = () => useSyncExternalStore(onPopState, openTitleId);

/** The Collection as the player left it. Each title's history entry holds it, so it outlives a refresh. */
export const leftCollectionUrl = (): string => window.history.state?.collectionUrl ?? "/";

/** Goes to another page of the app. Everything that follows the URL hears of it as it does of Back and Forward. */
export function navigate(url: string) {
  const current = window.location.pathname + window.location.search;
  if (url === current) return window.scrollTo(0, 0);
  const fromCollection = openTitleId() === null;
  const collectionUrl = fromCollection ? current : leftCollectionUrl();
  window.history.pushState({ fromCollection, collectionUrl }, "", url);
  // Not before, or the entry just left would keep this as its scroll position.
  window.scrollTo(0, 0);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

/** Leaves a title's page: Back when it was opened from the Collection, which also keeps the scroll position. */
export function returnToCollection() {
  if (window.history.state?.fromCollection) window.history.back();
  else navigate(leftCollectionUrl());
}

/** Runs `go` in place of following the link, unless the click asks for a new tab, a window or a download. */
export function followInApp(e: MouseEvent, go: () => void) {
  if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  go();
}
