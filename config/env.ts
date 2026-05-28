import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.join(process.cwd(), ".env") });

const nodeEnv = process.env.NODE_ENV || "development";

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
} as const;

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
  console.log(`  IGDB_CLIENT_ID=${envStatus(config.igdbClientId)}`);
  console.log(`  IGDB_CLIENT_SECRET=${envStatus(config.igdbClientSecret)}`);
}

export function validateConfig(): void {
  if (config.isProd) {
    const missing: string[] = [];
    if (!config.jwtSecret) missing.push("JWT_SECRET");
    if (!config.mongodbUri) missing.push("MONGODB_URI");
    if (!config.igdbClientId) missing.push("IGDB_CLIENT_ID");
    if (!config.igdbClientSecret) missing.push("IGDB_CLIENT_SECRET");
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
