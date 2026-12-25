import mongoose from "mongoose";
import { config, resolveDbName } from "../config/env.ts";

export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === mongoose.ConnectionStates.connected;
}

export async function connectDatabase(): Promise<void> {
  const MONGODB_URI = config.mongodbUri;
  if (!MONGODB_URI) {
    if (config.isProd) {
      throw new Error("MONGODB_URI is required");
    }
    console.warn("MONGODB_URI not found. Database features will not work.");
    return;
  }

  const dbName = resolveDbName(MONGODB_URI);

  if (config.isDev && (MONGODB_URI.includes("localhost") || MONGODB_URI.includes("127.0.0.1"))) {
    console.warn(
      "Using local MongoDB. Games stored in Atlas will not appear until MONGODB_URI is your Atlas connection string."
    );
  }

  try {
    await mongoose.connect(MONGODB_URI, {
      dbName,
      serverSelectionTimeoutMS: 10000,
    });
    console.log(`Connected to MongoDB → ${dbName}`);
  } catch (err) {
    console.error("MongoDB connection error:", err);
    if (config.isProd) {
      throw err instanceof Error ? err : new Error("MongoDB connection failed");
    }
  }
}
