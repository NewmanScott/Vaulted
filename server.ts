import express from "express";
import type { Server } from "http";
import mongoose from "mongoose";
import path from "path";
import { createServer as createViteServer } from "vite";
import { config, validateConfig } from "./config/env.ts";
import { createApp } from "./server/app.ts";
import { migrateMissingStatuses } from "./server/collection/collection.ts";
import { ensureGameIndexes } from "./server/collection/gameModel.ts";
import { connectDatabase, isDatabaseConnected } from "./server/database.ts";

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  validateConfig();
  console.log(`Starting in ${config.nodeEnv} mode`);

  await connectDatabase();
  await ensureGameIndexes();
  if (isDatabaseConnected()) {
    const migrated = await migrateMissingStatuses();
    if (migrated > 0) {
      console.log(`Gave ${migrated} Game(s) saved before Status existed the Status Playing`);
    }
  }

  const app = createApp();

  if (config.isDev) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  await new Promise<void>((resolve, reject) => {
    const server = app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running on http://localhost:${PORT}`);
      resolve();
    });

    server.on("error", (err: NodeJS.ErrnoException) => {
      if (err.code === "EADDRINUSE") {
        console.error(`Port ${PORT} is already in use. Close the other server (Ctrl+C in that terminal) and try again.`);
      }
      reject(err);
    });

    registerShutdown(server);
  });
}

function registerShutdown(server: Server) {
  let shuttingDown = false;

  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n${signal} received. Shutting down...`);

    server.close(() => {
      void mongoose.connection.close().finally(() => process.exit(0));
    });

    setTimeout(() => process.exit(1), 5000).unref();
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

startServer().catch((err: Error) => {
  console.error("Failed to start server:", err.message);
  process.exit(1);
});
