import { describe, expect, it } from "vitest";
import { titleIdFromPath, titlePath } from "./titleUrl.ts";

describe("a title page's path", () => {
  it("holds the title's Catalog id", () => {
    expect(titlePath(1942)).toBe("/titles/1942");
    expect(titleIdFromPath("/titles/1942")).toBe(1942);
    expect(titleIdFromPath("/titles/1942/")).toBe(1942);
  });

  it.each(["/titles/abc", "/titles/", "/titles/0", "/titles/1.5", "/titles/99999999999999999999"])(
    "reads %s as a title nobody has",
    (path) => {
      expect(titleIdFromPath(path)).toBe(0);
    }
  );

  it.each(["/", "/titles", "/other/1942"])("is not %s", (path) => {
    expect(titleIdFromPath(path)).toBeNull();
  });
});
