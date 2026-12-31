import { describe, expect, it } from "vitest";
import { queryFromUrl, queryToUrl } from "./collectionUrl.ts";
import type { CollectionQuery } from "../types.ts";

const DEFAULTS: CollectionQuery = {
  search: "",
  sort: "addedAt",
  order: "desc",
  status: "all",
  platform: null,
  genre: null,
  page: 1,
  limit: 10,
};
const { limit: _limit, ...IN_URL } = DEFAULTS;

describe("the Collection view's URL", () => {
  it("is empty for the default view, whatever the page size", () => {
    expect(queryToUrl(DEFAULTS)).toBe("");
    expect(queryToUrl({ ...DEFAULTS, limit: 100 })).toBe("");
    expect(queryFromUrl("")).toEqual(IN_URL);
  });

  it("names only what differs from the default view", () => {
    expect(queryToUrl({ ...DEFAULTS, status: "backlog" })).toBe("?status=backlog");
    expect(queryToUrl({ ...DEFAULTS, sort: "title", order: "asc", page: 2 })).toBe("?sort=title-asc&page=2");
  });

  it("restores every part of the view", () => {
    const { limit: _, ...view } = {
      ...DEFAULTS,
      search: "mario",
      sort: "addedAt" as const,
      order: "asc" as const,
      status: "complete" as const,
      platform: 130,
      genre: 9,
      page: 3,
    };
    expect(queryFromUrl(queryToUrl({ ...view, limit: 10 }))).toEqual(view);
  });

  it.each(["two words", " padded ", "a&b=c", "#1", "100%", "%20", "1+1", "Pokémon", "ゼルダ", "?"])(
    "keeps the search text %j",
    (search) => {
      expect(queryFromUrl(queryToUrl({ ...DEFAULTS, search })).search).toBe(search);
    }
  );

  it.each([
    ["status", "finished", { status: "all" }],
    ["sort", "title-desc", { sort: "addedAt", order: "desc" }],
    ["sort", "title", { sort: "addedAt", order: "desc" }],
    ["platform", "switch", { platform: null }],
    ["genre", "-1", { genre: null }],
    ["page", "0", { page: 1 }],
    ["page", "1.5", { page: 1 }],
    ["page", "1e3", { page: 1 }],
    ["page", "99999999999999999999", { page: 1 }],
  ])("falls back for %s=%s alone, keeping the rest", (name, value, fallback) => {
    const params = new URLSearchParams("search=zelda&status=backlog&sort=title-asc&platform=130&genre=9&page=2");
    params.set(name, value);

    expect(queryFromUrl(`?${params}`)).toEqual({
      search: "zelda",
      status: "backlog",
      sort: "title",
      order: "asc",
      platform: 130,
      genre: 9,
      page: 2,
      ...fallback,
    });
  });
});
