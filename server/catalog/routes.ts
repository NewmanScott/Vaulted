import { Router } from "express";
import { MAX_CATALOG_LOOKUP, type TitlePreview } from "../../src/types.ts";
import { requireAuth, serverError } from "../http.ts";
import { isCatalogId, MAX_SIMILAR_TITLES, type Catalog } from "./catalog.ts";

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

  router.get("/titles/:igdbId", requireAuth, async (req, res) => {
    try {
      const igdbId = Number(req.params.igdbId);
      const title = isCatalogId(igdbId) ? await catalog.details(igdbId) : null;
      if (!title) return res.status(404).json({ error: "The Catalog has no such title." });

      res.json(title);
    } catch (error: unknown) {
      console.error("Catalog title error:", error);
      res.status(502).json({ error: "The Catalog isn't answering right now. Try again in a moment." });
    }
  });

  router.get("/titles/:igdbId/similar", requireAuth, async (req, res) => {
    try {
      const igdbId = Number(req.params.igdbId);
      if (!isCatalogId(igdbId)) return res.status(404).json({ error: "The Catalog has no such title." });

      const similar: TitlePreview[] = (await catalog.similarTo([igdbId]))
        .filter((title) => title.igdbId !== igdbId)
        // By id when rated the same, since the Catalog answers in any order.
        .sort((a, b) => (b.catalogRating ?? -1) - (a.catalogRating ?? -1) || a.igdbId - b.igdbId)
        .slice(0, MAX_SIMILAR_TITLES)
        .map(({ igdbId, title, coverUrl }) => ({ igdbId, title, coverUrl }));
      res.json(similar);
    } catch (error: unknown) {
      console.error("Catalog similar titles error:", error);
      res.status(502).json({ error: "The Catalog isn't answering right now. Try again in a moment." });
    }
  });

  return router;
}
