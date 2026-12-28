import mongoose from "mongoose";
import { parseArgs } from "util";
import { config, missingDataEnv, selectedCatalogAdapter } from "./config/env.ts";
import { configuredCatalog } from "./server/catalog/configuredCatalog.ts";
import { backfillGenresAndPlatforms } from "./server/collection/backfill.ts";
import { connectDatabase, isDatabaseConnected } from "./server/database.ts";

async function run() {
  // Throws on anything else, so a mistyped --dry-run never writes.
  const { values } = parseArgs({ options: { "dry-run": { type: "boolean" } } });
  // npm keeps the flag for itself when the "--" before it is left out.
  const dryRun = values["dry-run"] || process.env.npm_config_dry_run === "true";

  const missing = missingDataEnv(config, selectedCatalogAdapter());
  if (missing.length) throw new Error(`Missing required env vars: ${missing.join(", ")}`);

  // Leave indexes to the server: a dry run must write nothing at all.
  mongoose.set({ autoIndex: false, autoCreate: false });
  await connectDatabase();
  if (!isDatabaseConnected()) throw new Error("Could not connect to MongoDB");

  const result = await backfillGenresAndPlatforms(configuredCatalog(), { dryRun });

  if (dryRun) console.log("Dry run: nothing was written. A real run would give these counts.");
  console.log(`Games updated: ${result.updated}`);
  console.log(`Games skipped (already filled in): ${result.skipped}`);
  console.log(`Games not found in the Catalog: ${result.notFound}`);
  if (result.error) {
    console.log(`Games not done: ${result.remaining}`);
    // Only the message: the whole error holds the request's credentials.
    const reason = result.error instanceof Error ? result.error.message : String(result.error);
    throw new Error(`A batch failed: ${reason}.${dryRun ? "" : " Run it again to continue from there."}`);
  }
}

run()
  .catch((err: Error) => {
    console.error("Backfill failed:", err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
