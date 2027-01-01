import { useSyncExternalStore, type MouseEvent } from "react";
import { wholeNumber } from "./collectionUrl";

export const titlePath = (igdbId: number) => `/titles/${igdbId}`;

export const STATS_PATH = "/stats";

/** A page of the app. A title's page is its Catalog id: 0, which no title has, when the path is malformed. */
export type Page = "collection" | "stats" | number;

export function pageFromPath(pathname: string): Page {
  if (/^\/stats\/?$/.test(pathname)) return "stats";
  const title = /^\/titles\/([^/]*)\/?$/.exec(pathname);
  return title ? (wholeNumber(title[1]) ?? 0) : "collection";
}

/** The page open now. */
export const openPage = () => pageFromPath(window.location.pathname);

function onPopState(changed: () => void) {
  window.addEventListener("popstate", changed);
  return () => window.removeEventListener("popstate", changed);
}

export const useOpenPage = () => useSyncExternalStore(onPopState, openPage);

/** The Collection as the player left it. The history entry of every other page holds it, so it outlives a refresh. */
export const leftCollectionUrl = (): string => window.history.state?.collectionUrl ?? "/";

/** Goes to another page of the app. Everything that follows the URL hears of it as it does of Back and Forward. */
export function navigate(url: string) {
  const current = window.location.pathname + window.location.search;
  if (url === current) return window.scrollTo(0, 0);
  const fromCollection = openPage() === "collection";
  const collectionUrl = fromCollection ? current : leftCollectionUrl();
  // How many entries back the Collection is: not known when the first page opened was another one.
  const since: number | undefined = fromCollection ? 0 : window.history.state?.sinceCollection;
  const sinceCollection = since === undefined ? undefined : since + 1;
  window.history.pushState({ sinceCollection, collectionUrl }, "", url);
  // Not before, or the entry just left would keep this as its scroll position.
  window.scrollTo(0, 0);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

/** Leaves a title's page or Stats: back to the Collection's own entry when it has one, which also keeps the scroll position. */
export function returnToCollection() {
  const since = window.history.state?.sinceCollection;
  if (since) window.history.go(-since);
  else navigate(leftCollectionUrl());
}

/** Runs `go` in place of following the link, unless the click asks for a new tab, a window or a download. */
export function followInApp(e: MouseEvent, go: () => void) {
  if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  go();
}
