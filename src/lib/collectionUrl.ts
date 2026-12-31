import type { CollectionQuery, SortOption, SortOrder } from "../types";
import { STATUS_FILTERS } from "./gameStatus";

/** The sorts the player can choose, each named as the URL names it. The first is the default. */
export const SORT_CHOICES: { value: `${SortOption}-${SortOrder}`; label: string; sort: SortOption; order: SortOrder }[] = [
  { value: "addedAt-desc", label: "Recent", sort: "addedAt", order: "desc" },
  { value: "addedAt-asc", label: "Oldest", sort: "addedAt", order: "asc" },
  { value: "rating-desc", label: "Rating", sort: "rating", order: "desc" },
  { value: "title-asc", label: "A–Z", sort: "title", order: "asc" },
];

/** What the URL keeps of the view: all of it but the page size. */
export type UrlQuery = Omit<CollectionQuery, "limit">;

/** The query part of the view's URL, leaving out defaults: "" for the default view, otherwise starting with "?". */
export function queryToUrl({ search, status, sort, order, platform, genre, page }: CollectionQuery): string {
  const params = new URLSearchParams();
  const sortValue = `${sort}-${order}`;
  if (search) params.set("search", search);
  if (status !== "all") params.set("status", status);
  if (sortValue !== SORT_CHOICES[0].value) params.set("sort", sortValue);
  if (platform !== null) params.set("platform", String(platform));
  if (genre !== null) params.set("genre", String(genre));
  if (page !== 1) params.set("page", String(page));
  const text = params.toString();
  return text && `?${text}`;
}

export function wholeNumber(text: string | null): number | null {
  return text && /^[1-9]\d*$/.test(text) && Number.isSafeInteger(Number(text)) ? Number(text) : null;
}

/** The view a URL's query describes. Anything missing or unrecognised becomes its default. */
export function queryFromUrl(text: string): UrlQuery {
  const params = new URLSearchParams(text);
  const { sort, order } = SORT_CHOICES.find(({ value }) => value === params.get("sort")) ?? SORT_CHOICES[0];
  return {
    search: params.get("search") ?? "",
    status: STATUS_FILTERS.find(({ value }) => value === params.get("status"))?.value ?? "all",
    sort,
    order,
    platform: wholeNumber(params.get("platform")),
    genre: wholeNumber(params.get("genre")),
    page: wholeNumber(params.get("page")) ?? 1,
  };
}
