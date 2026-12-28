import express, { type Express } from "express";
import mongoose from "mongoose";
import { config } from "../config/env.ts";
import { authRoutes } from "./auth/routes.ts";
import type { Catalog } from "./catalog/catalog.ts";
import { configuredCatalog } from "./catalog/configuredCatalog.ts";
import { catalogRoutes } from "./catalog/routes.ts";
import { collectionRoutes } from "./collection/routes.ts";
import { isDatabaseConnected } from "./database.ts";

/** Assembles the API: middleware and every module's routes. Static and dev serving is added by the entry point. */
export function createApp({ catalog = configuredCatalog() }: { catalog?: Catalog } = {}): Express {
  const app = express();

  if (config.isDev) {
    app.use((req, res, next) => {
      const start = Date.now();
      res.on("finish", () => {
        console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - start}ms`);
      });
      next();
    });
  }

  // A full import batch is far over the default 100 KB: 500 Games with 500 characters of Notes, up to 6 bytes each.
  app.use("/api/games/import", express.json({ limit: "2mb" }));
  app.use(express.json());

  app.use("/api/auth", authRoutes());

  app.get("/api/health", (_req, res) => {
    const connected = isDatabaseConnected();
    const payload = config.isDev
      ? {
          connected,
          database: mongoose.connection.name || null,
          collection: config.mongodbCollection,
          host: mongoose.connection.host || null,
        }
      : { connected };

    if (config.isProd && !connected) {
      return res.status(503).json(payload);
    }
    res.json(payload);
  });

  app.use("/api/igdb", catalogRoutes(catalog));
  app.use("/api/games", collectionRoutes(catalog));

  return app;
}
