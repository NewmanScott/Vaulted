import { Router } from "express";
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

  return router;
}
