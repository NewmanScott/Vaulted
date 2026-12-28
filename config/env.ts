import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.join(process.cwd(), ".env") });

const nodeEnv = process.env.NODE_ENV || "development";

export type CatalogAdapter = "igdb" | "fake";

/** Picks the Catalog adapter from CATALOG_ADAPTER. Defaults to IGDB; the fake is refused in production. */
export function catalogAdapterFor(value: string | undefined, isProd: boolean): CatalogAdapter {
  const adapter = value?.trim().toLowerCase() || "igdb";
  if (adapter !== "igdb" && adapter !== "fake") {
    throw new Error(`Unknown CATALOG_ADAPTER "${value}": use "igdb" or "fake"`);
  }
  if (adapter === "fake" && isProd) {
    throw new Error("CATALOG_ADAPTER=fake is not allowed in production");
  }
  return adapter;
}

export const config = {
  nodeEnv,
  isDev: nodeEnv !== "production",
  isProd: nodeEnv === "production",
  jwtSecret:
    process.env.JWT_SECRET ||
    (nodeEnv === "production" ? "" : "dev-secret-change-in-production"),
  mongodbUri: process.env.MONGODB_URI?.trim() || "",
  mongodbDbName: process.env.MONGODB_DB_NAME?.trim() || "",
  mongodbCollection: process.env.MONGODB_COLLECTION || "games",
  igdbClientId: process.env.IGDB_CLIENT_ID?.trim() || "",
  igdbClientSecret: process.env.IGDB_CLIENT_SECRET?.trim() || "",
  catalogAdapterEnv: process.env.CATALOG_ADAPTER,
} as const;

/**
 * The Catalog adapter this process uses. Parsed on call, not at import, so a bad value
 * fails in `validateConfig` with a clear startup error instead of while modules load.
 */
export function selectedCatalogAdapter(): CatalogAdapter {
  return catalogAdapterFor(config.catalogAdapterEnv, config.isProd);
}

/** The env vars that are unset and needed to reach the database and the Catalog. */
export function missingDataEnv(
  values: Pick<typeof config, "mongodbUri" | "igdbClientId" | "igdbClientSecret">,
  adapter: CatalogAdapter
): string[] {
  const missing: string[] = [];
  if (!values.mongodbUri) missing.push("MONGODB_URI");
  if (adapter === "igdb" && !values.igdbClientId) missing.push("IGDB_CLIENT_ID");
  if (adapter === "igdb" && !values.igdbClientSecret) missing.push("IGDB_CLIENT_SECRET");
  return missing;
}

/** The production env vars that are unset. The fake Catalog is refused in production, so IGDB is always required there. */
export function missingProductionEnv(
  values: Pick<typeof config, "jwtSecret" | "mongodbUri" | "igdbClientId" | "igdbClientSecret">
): string[] {
  return [...(values.jwtSecret ? [] : ["JWT_SECRET"]), ...missingDataEnv(values, "igdb")];
}

function envStatus(value: string): string {
  return value ? "set" : "not set";
}

function logConfig(): void {
  const dbName = config.mongodbDbName || (config.mongodbUri ? resolveDbName(config.mongodbUri) : "vaulted");
  console.log("Config:");
  console.log(`  NODE_ENV=${config.nodeEnv}`);
  console.log(`  MONGODB_URI=${envStatus(config.mongodbUri)}`);
  console.log(`  MONGODB_DB_NAME=${config.mongodbDbName || dbName}`);
  console.log(`  MONGODB_COLLECTION=${config.mongodbCollection}`);
  console.log(`  JWT_SECRET=${envStatus(config.jwtSecret)}`);
  console.log(`  CATALOG_ADAPTER=${selectedCatalogAdapter()}`);
  console.log(`  IGDB_CLIENT_ID=${envStatus(config.igdbClientId)}`);
  console.log(`  IGDB_CLIENT_SECRET=${envStatus(config.igdbClientSecret)}`);
}

export function validateConfig(): void {
  selectedCatalogAdapter();

  if (config.isProd) {
    const missing = missingProductionEnv(config);
    if (missing.length) {
      throw new Error(`Missing required production env vars: ${missing.join(", ")}`);
    }
  }

  if (config.isDev) {
    if (config.jwtSecret === "dev-secret-change-in-production") {
      console.warn("Using default JWT_SECRET — set JWT_SECRET in .env for local dev.");
    }
    logConfig();
  }
}

export function resolveDbName(uri: string): string {
  if (config.mongodbDbName) {
    return config.mongodbDbName;
  }
  const match = uri.match(/mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/);
  if (match?.[1]) return match[1];
  return "vaulted";
}
