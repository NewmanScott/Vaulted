import { Router } from "express";
import { MAX_CATALOG_LOOKUP } from "../../src/types.ts";
import { isCatalogId } from "../collection/collection.ts";
import { requireAuth, serverError } from "../http.ts";
import type { Catalog } from "./catalog.ts";

export function catalogRoutes(catalog: Catalog): Router {
  const router = Router();

  router.post("/search", requireAuth, async (req, res) => {
    try {
      const { query } = req.body;
      if (typeof query !== "string" || !query.trim()) {
        return res.status(400).json({ error: "Search query is required" });
      }

      res.json(await catalog.search(query.trim()));
    } catch (error: unknown) {
      console.error("Catalog search error:", error);
      res.status(500).json({ error: serverError(error) });
    }
  });

  router.post("/lookup", requireAuth, async (req, res) => {
    try {
      const { igdbIds } = req.body;
      if (!Array.isArray(igdbIds) || igdbIds.length > MAX_CATALOG_LOOKUP || !igdbIds.every(isCatalogId)) {
        return res.status(400).json({ error: `Look up at most ${MAX_CATALOG_LOOKUP} Catalog ids at a time` });
      }

      res.json(await catalog.lookup(igdbIds));
    } catch (error: unknown) {
      console.error("Catalog lookup error:", error);
      res.status(500).json({ error: serverError(error) });
    }
  });

  return router;
}
