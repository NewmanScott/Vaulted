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

function collectionOf(req: AuthRequest) {
  return collectionFor(req.userId!);
}

export function collectionRoutes(): Router {
  const router = Router();
  router.use(requireAuth, requireDatabase);

  router.get("/stats", async (req: AuthRequest, res) => {
    try {
      res.json(await collectionOf(req).stats());
    } catch (error) {
      sendError(res, error, "GET /api/games/stats");
    }
  });

  router.get("/", async (req: AuthRequest, res) => {
    try {
      res.json(await collectionOf(req).list(req.query));
    } catch (error) {
      sendError(res, error, "GET /api/games", { stack: true });
    }
  });

  router.post("/", async (req: AuthRequest, res) => {
    try {
      res.status(201).json(await collectionOf(req).add(req.body));
    } catch (error) {
      sendError(res, error, "POST /api/games");
    }
  });

  router.patch("/:id", async (req: AuthRequest, res) => {
    try {
      res.json(await collectionOf(req).update(req.params.id, req.body));
    } catch (error) {
      sendError(res, error, "PATCH /api/games");
    }
  });

  router.delete("/:id", async (req: AuthRequest, res) => {
    try {
      await collectionOf(req).remove(req.params.id);
      res.json({ message: "Game removed" });
    } catch (error) {
      sendError(res, error, "DELETE /api/games");
    }
  });

  return router;
}
