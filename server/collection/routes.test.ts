import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { config } from "../../config/env.ts";
import { MAX_CATALOG_LOOKUP } from "../../src/types.ts";
import { createApp } from "../app.ts";
import { createFakeCatalog } from "../catalog/fakeCatalog.ts";
import { useTestDatabase } from "../testDatabase.ts";

useTestDatabase();

const titles = Array.from({ length: MAX_CATALOG_LOOKUP }, (_, i) => ({
  igdbId: i + 1,
  title: `Title ${i + 1}`,
  coverUrl: null,
  releaseYear: null,
  genres: [],
  platforms: [],
}));

let server: Server;
beforeAll(async () => {
  const app = createApp({ catalog: createFakeCatalog(titles) });
  await new Promise<void>((resolve) => (server = app.listen(0, resolve)));
});
afterAll(() => {
  server.close();
});

const token = jwt.sign({ userId: new mongoose.Types.ObjectId().toString() }, config.jwtSecret);

function post(path: string, body: unknown, headers: Record<string, string> = { Authorization: `Bearer ${token}` }) {
  return fetch(`http://localhost:${(server.address() as AddressInfo).port}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

describe("POST /api/games/import", () => {
  it("takes a full batch with the longest Notes", async () => {
    const games = titles.map(({ igdbId }) => ({ igdbId, status: "backlog", notes: "語".repeat(500) }));

    const response = await post("/api/games/import", { games });

    expect(response.status).toBe(200);
    const results = await response.json();
    expect(results).toHaveLength(MAX_CATALOG_LOOKUP);
    expect(results.every((result: { outcome: string }) => result.outcome === "added")).toBe(true);
  });

  it.each([[undefined], ["x"], [[]], [Array(MAX_CATALOG_LOOKUP + 1).fill({ igdbId: 1 })]])(
    "refuses anything but a list of 1 to 500 Games",
    async (games) => {
      expect((await post("/api/games/import", { games })).status).toBe(400);
    }
  );

  it("needs a session", async () => {
    expect((await post("/api/games/import", { games: [{ igdbId: 1 }] }, {})).status).toBe(401);
  });
});

describe("POST /api/igdb/lookup", () => {
  it("finds titles by Catalog id, leaving out unknown ones", async () => {
    const response = await post("/api/igdb/lookup", { igdbIds: [2, 9999] });
    expect(await response.json()).toMatchObject([{ igdbId: 2, title: "Title 2" }]);
  });

  it.each([[undefined], [["1); delete"]], [[1.5]], [Array(MAX_CATALOG_LOOKUP + 1).fill(1)]])(
    "refuses anything but a list of up to 500 Catalog ids",
    async (igdbIds) => {
      expect((await post("/api/igdb/lookup", { igdbIds })).status).toBe(400);
    }
  );
});
