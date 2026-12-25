import { describe, expect, it } from "vitest";
import { catalogAdapterFor, missingProductionEnv } from "./env.ts";

describe("catalogAdapterFor", () => {
  it("defaults to IGDB", () => {
    expect(catalogAdapterFor(undefined, false)).toBe("igdb");
    expect(catalogAdapterFor("", true)).toBe("igdb");
  });

  it("selects the fake outside production, ignoring case and whitespace", () => {
    expect(catalogAdapterFor(" Fake ", false)).toBe("fake");
  });

  it("refuses the fake in production with a clear error", () => {
    expect(() => catalogAdapterFor("fake", true)).toThrow(
      "CATALOG_ADAPTER=fake is not allowed in production"
    );
  });

  it("rejects an unknown adapter", () => {
    expect(() => catalogAdapterFor("steam", false)).toThrow(
      'Unknown CATALOG_ADAPTER "steam": use "igdb" or "fake"'
    );
  });
});

describe("missingProductionEnv", () => {
  const complete = {
    jwtSecret: "s",
    mongodbUri: "mongodb://db",
    igdbClientId: "id",
    igdbClientSecret: "secret",
  };

  it("requires IGDB credentials in production", () => {
    expect(missingProductionEnv({ ...complete, igdbClientId: "", igdbClientSecret: "" })).toEqual([
      "IGDB_CLIENT_ID",
      "IGDB_CLIENT_SECRET",
    ]);
  });

  it("reports nothing when everything is set", () => {
    expect(missingProductionEnv(complete)).toEqual([]);
  });
});
