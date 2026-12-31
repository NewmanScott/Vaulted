import { describe, expect, it } from "vitest";
import { pageFromPath, titlePath } from "./pageUrl.ts";

describe("the page a path names", () => {
  it("is a title, by its Catalog id", () => {
    expect(titlePath(1942)).toBe("/titles/1942");
    expect(pageFromPath("/titles/1942")).toBe(1942);
    expect(pageFromPath("/titles/1942/")).toBe(1942);
  });

  it.each(["/titles/abc", "/titles/", "/titles/0", "/titles/1.5", "/titles/99999999999999999999"])(
    "is a title nobody has for %s",
    (path) => {
      expect(pageFromPath(path)).toBe(0);
    }
  );

  it.each(["/stats", "/stats/"])("is Stats for %s", (path) => {
    expect(pageFromPath(path)).toBe("stats");
  });

  it.each(["/", "/titles", "/other/1942", "/stats/1942", "/statistics"])("is the Collection for %s", (path) => {
    expect(pageFromPath(path)).toBe("collection");
  });
});
