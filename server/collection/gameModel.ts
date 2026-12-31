import mongoose from "mongoose";
import { config } from "../../config/env.ts";
import { isDatabaseConnected } from "../database.ts";
import { getHighResCoverUrl } from "../../src/lib/coverUrl.ts";
import { GAME_STATUSES, NOTES_MAX_LENGTH, RATING_MAX, RATING_MIN, type CatalogTag, type GameStatus } from "../../src/types.ts";

const catalogTagSchema = new mongoose.Schema(
  { id: { type: Number, required: true }, name: { type: String, required: true } },
  { _id: false }
);

const gameSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    igdbId: { type: Number, required: true },
    title: { type: String, required: true },
    coverUrl: { type: String },
    rating: { type: Number, default: null, min: RATING_MIN, max: RATING_MAX },
    notes: { type: String, default: "", maxlength: NOTES_MAX_LENGTH },
    status: { type: String, enum: [...GAME_STATUSES], default: "playing" },
    // Calendar days as YYYY-MM-DD, not Dates: they name a day where the player is, whatever the time zone.
    startedOn: { type: String, default: null },
    finishedOn: { type: String, default: null },
    addedAt: { type: Date, default: Date.now },
    releaseYear: { type: Number },
    genres: [catalogTagSchema],
    availablePlatforms: [catalogTagSchema],
    platformId: { type: Number, default: null },
  },
  { timestamps: true, collection: config.mongodbCollection }
);

gameSchema.index({ userId: 1, igdbId: 1 }, { unique: true });
// For the totals of one title, across every Collection.
gameSchema.index({ igdbId: 1 });

export const GameModel = mongoose.model("Game", gameSchema);

function toCoverUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  return getHighResCoverUrl(value);
}

/**
 * Converts a stored Game document to the shared Game shape, tolerating old field names.
 * Status is read as stored: migrateMissingStatuses has given every Game one by the time anything reads it.
 */
export function toGame(doc: Record<string, unknown>) {
  return {
    _id: doc._id,
    igdbId: doc.igdbId ?? doc.id ?? 0,
    title: doc.title ?? doc.name ?? "Unknown",
    coverUrl: toCoverUrl(doc.coverUrl ?? doc.cover ?? doc.image ?? null),
    rating: doc.rating ?? null,
    notes: (doc.notes ?? doc.description ?? "").toString().slice(0, NOTES_MAX_LENGTH),
    status: doc.status as GameStatus,
    startedOn: (doc.startedOn ?? null) as string | null,
    finishedOn: (doc.finishedOn ?? null) as string | null,
    releaseYear: doc.releaseYear ?? doc.year ?? null,
    genres: (doc.genres ?? []) as CatalogTag[],
    availablePlatforms: (doc.availablePlatforms ?? []) as CatalogTag[],
    platformId: (doc.platformId ?? null) as number | null,
    addedAt: doc.addedAt ?? doc.createdAt,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/** Syncs the Game indexes and drops the legacy global igdbId index. */
export async function ensureGameIndexes(): Promise<void> {
  if (!isDatabaseConnected()) return;

  try {
    await GameModel.syncIndexes();
    const indexes = await GameModel.collection.indexes();
    const legacyGlobalIgdbIndex = indexes.find(
      (idx) => idx.name === "igdbId_1" && idx.unique && !idx.key.userId
    );
    if (legacyGlobalIgdbIndex) {
      await GameModel.collection.dropIndex("igdbId_1");
      console.log("Dropped legacy igdbId unique index — games are scoped per user");
    }
  } catch (err) {
    console.warn("Game index setup:", err);
  }
}

/**
 * Gives the Status Playing to every Game saved before Status existed: one with no Status, or a stored
 * value that is not one of the four. Idempotent, and run at startup before anything reads Games.
 * Unlike index setup it does not swallow errors: reads rely on it, so the server must not start without it.
 * Returns how many Games it changed.
 */
export async function migrateMissingStatuses(): Promise<number> {
  if (!isDatabaseConnected()) return 0;

  const result = await GameModel.collection.updateMany(
    { status: { $nin: [...GAME_STATUSES] } },
    { $set: { status: "playing" } }
  );
  return result.modifiedCount;
}
