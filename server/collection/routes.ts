import { Router, type Response } from "express";
import { config } from "../../config/env.ts";
import { MAX_CATALOG_LOOKUP } from "../../src/types.ts";
import { User } from "../auth/userModel.ts";
import { isCatalogId, type Catalog } from "../catalog/catalog.ts";
import { requireAuth, requireDatabase, serverError, SESSION_ENDED, type AuthRequest } from "../http.ts";
import { recommendFrom, type TasteGame } from "../recommendation/recommendation.ts";
import { CollectionError, collectionFor, titleTotals, type CollectionErrorCode } from "./collection.ts";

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

/**
 * Runs an add and answers with its result, unless the account was deleted meanwhile: then the Games would belong to
 * nobody, so they are taken back. Checked after saving, since deleting an account clears its Games once more at the end.
 */
async function addForAccount(req: AuthRequest, res: Response, status: number, add: () => Promise<unknown>) {
  let added: unknown;
  try {
    added = await add();
  } finally {
    // A failed add may have saved some Games too.
    if (!(await User.exists({ _id: req.userId }))) {
      await collectionFor(req.userId!).clear();
      return res.status(401).json({ error: SESSION_ENDED });
    }
  }
  res.status(status).json(added);
}

export function collectionRoutes(catalog: Catalog): Router {
  const router = Router();

  // ?timeZone=<IANA name>, for the month a Game was added in.
  router.get("/stats", requireAuth, requireDatabase, async (req: AuthRequest, res) => {
    try {
      res.json(await collectionFor(req.userId!).stats(req.query.timeZone));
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

  // The Game the player has for a Catalog title, or null.
  router.get("/title/:igdbId", requireAuth, requireDatabase, async (req: AuthRequest, res) => {
    try {
      res.json(await collectionFor(req.userId!).gameOfTitle(Number(req.params.igdbId)));
    } catch (error) {
      sendError(res, error, "GET /api/games/title");
    }
  });

  // What every player has made of a Catalog title, as totals.
  router.get("/title/:igdbId/totals", requireAuth, requireDatabase, async (req: AuthRequest, res) => {
    try {
      res.json(await titleTotals(Number(req.params.igdbId)));
    } catch (error) {
      sendError(res, error, "GET /api/games/title/totals");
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
      await addForAccount(req, res, 201, () => collectionFor(req.userId!).add(req.body));
    } catch (error) {
      sendError(res, error, "POST /api/games");
    }
  });

  // {games} → what became of each. Titles, covers and tags are looked up here, never taken from the request.
  router.post("/import", requireAuth, requireDatabase, async (req: AuthRequest, res) => {
    try {
      const games: unknown = req.body.games;
      if (!Array.isArray(games) || games.length === 0 || games.length > MAX_CATALOG_LOOKUP) {
        throw new CollectionError("invalid", `Import from 1 to ${MAX_CATALOG_LOOKUP} Games at a time`);
      }
      const ids = new Set(games.map((game) => game?.igdbId).filter(isCatalogId));
      const titles = await catalog.lookup([...ids]);
      await addForAccount(req, res, 200, () => collectionFor(req.userId!).importGames(games, titles));
    } catch (error) {
      sendError(res, error, "POST /api/games/import");
    }
  });

  // {shown: [<Catalog id>, …]} → titles to add, none of them shown already. A POST because the list can outgrow a URL.
  router.post("/recommendations", requireAuth, requireDatabase, async (req: AuthRequest, res) => {
    try {
      const shown: unknown = req.body.shown ?? [];
      if (!Array.isArray(shown) || !shown.every(isCatalogId)) {
        throw new CollectionError("invalid", "Titles already shown must be a list of Catalog ids");
      }
      const games = (await collectionFor(req.userId!).everyGame()) as unknown as TasteGame[];
      res.json(await recommendFrom(catalog, games, shown));
    } catch (error) {
      sendError(res, error, "POST /api/games/recommendations");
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
