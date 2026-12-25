import { describe, expect, it } from "vitest";
import { catalogAdapterFor, missingProductionEnv } from "./env.ts";

describe("catalogAdapterFor", () => {
  it("defaults to IGDB", () => {
    expect(catalogAdapterFor(undefined, "development")).toBe("igdb");
    expect(catalogAdapterFor("", "production")).toBe("igdb");
  });

  it("selects the fake outside production, ignoring case and whitespace", () => {
    expect(catalogAdapterFor(" Fake ", "development")).toBe("fake");
    expect(catalogAdapterFor("fake", "test")).toBe("fake");
  });

  it("refuses the fake in production with a clear error", () => {
    expect(() => catalogAdapterFor("fake", "production")).toThrow(
      "CATALOG_ADAPTER=fake is not allowed in production"
    );
  });

  it("rejects an unknown adapter", () => {
    expect(() => catalogAdapterFor("steam", "development")).toThrow(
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
