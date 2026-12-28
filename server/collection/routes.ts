import { Router, type Response } from "express";
import { config } from "../../config/env.ts";
import { requireAuth, requireDatabase, serverError, type AuthRequest } from "../http.ts";
import { CollectionError, collectionFor, type CollectionErrorCode } from "./collection.ts";

const STATUS_BY_CODE: Record<CollectionErrorCode, number> = {
  not_found: 404,
  duplicate: 409,
  invalid: 400,
};

/** The one place that maps Collection errors to HTTP status codes. Anything else is a 500. */
function sendError(res: Response, error: unknown, label: string, options: { stack?: boolean } = {}) {
  if (error instanceof CollectionError) {
    return res.status(STATUS_BY_CODE[error.code]).json({ error: error.message });
  }
  console.error(`${label} error:`, error);
  res.status(500).json({
    error: serverError(error),
    ...(options.stack ? { stack: config.isDev && error instanceof Error ? error.stack : undefined } : {}),
  });
}

export function collectionRoutes(): Router {
  const router = Router();

  router.get("/stats", requireAuth, requireDatabase, async (req: AuthRequest, res) => {
    try {
      res.json(await collectionFor(req.userId!).stats());
    } catch (error) {
      sendError(res, error, "GET /api/games/stats");
    }
  });

  router.get("/year-in-review", requireAuth, requireDatabase, async (req: AuthRequest, res) => {
    try {
      res.json(await collectionFor(req.userId!).yearInReview());
    } catch (error) {
      sendError(res, error, "GET /api/games/year-in-review");
    }
  });

  router.get("/filter-choices", requireAuth, requireDatabase, async (req: AuthRequest, res) => {
    try {
      res.json(await collectionFor(req.userId!).filterChoices());
    } catch (error) {
      sendError(res, error, "GET /api/games/filter-choices");
    }
  });

  router.get("/all", requireAuth, requireDatabase, async (req: AuthRequest, res) => {
    try {
      res.json(await collectionFor(req.userId!).everyGame());
    } catch (error) {
      sendError(res, error, "GET /api/games/all");
    }
  });

  // ?mode=random|longest&after=<id just shown>&exclude=<id>,<id>
  router.get("/suggestion", requireAuth, requireDatabase, async (req: AuthRequest, res) => {
    try {
      res.json(await collectionFor(req.userId!).suggest(req.query));
    } catch (error) {
      sendError(res, error, "GET /api/games/suggestion");
    }
  });

  // ?igdbIds=1,2,3 → the Status of each of those Catalog titles already in the Collection.
  router.get("/statuses", requireAuth, requireDatabase, async (req: AuthRequest, res) => {
    try {
      const raw = typeof req.query.igdbIds === "string" ? req.query.igdbIds : "";
      const ids = raw ? raw.split(",").map(Number) : [];
      res.json(await collectionFor(req.userId!).statusesOf(ids));
    } catch (error) {
      sendError(res, error, "GET /api/games/statuses");
    }
  });

  router.get("/", requireAuth, requireDatabase, async (req: AuthRequest, res) => {
    try {
      res.json(await collectionFor(req.userId!).list(req.query));
    } catch (error) {
      sendError(res, error, "GET /api/games", { stack: true });
    }
  });

  router.post("/", requireAuth, requireDatabase, async (req: AuthRequest, res) => {
    try {
      res.status(201).json(await collectionFor(req.userId!).add(req.body));
    } catch (error) {
      sendError(res, error, "POST /api/games");
    }
  });

  router.patch("/:id", requireAuth, requireDatabase, async (req: AuthRequest, res) => {
    try {
      res.json(await collectionFor(req.userId!).update(req.params.id, req.body));
    } catch (error) {
      sendError(res, error, "PATCH /api/games");
    }
  });

  router.delete("/:id", requireAuth, requireDatabase, async (req: AuthRequest, res) => {
    try {
      await collectionFor(req.userId!).remove(req.params.id);
      res.json({ message: "Game removed" });
    } catch (error) {
      sendError(res, error, "DELETE /api/games");
    }
  });

  return router;
}
