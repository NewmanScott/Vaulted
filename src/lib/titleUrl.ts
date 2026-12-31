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

/** Goes to another page of the app. Everything that follows the URL hears of it as it does of Back and Forward. */
export function navigate(url: string) {
  window.history.pushState({ fromCollection: openTitleId() === null }, "", url);
  window.scrollTo(0, 0);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

/** Leaves a title's page: Back when it was opened from the Collection, which also keeps the scroll position. */
export function returnToCollection(url: string) {
  if (window.history.state?.fromCollection) window.history.back();
  else navigate(url);
}

/** Runs `go` in place of following the link, unless the click asks for a new tab, a window or a download. */
export function followInApp(e: MouseEvent, go: () => void) {
  if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  go();
}
