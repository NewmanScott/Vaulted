import mongoose from "mongoose";
import { config } from "../../config/env.ts";
import { isDatabaseConnected } from "../database.ts";
import { getHighResCoverUrl } from "../../src/lib/coverUrl.ts";
import { isValidGameStatus } from "../../src/lib/gameStatus.ts";
import { GAME_STATUSES, NOTES_MAX_LENGTH } from "../../src/types.ts";

const gameSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    igdbId: { type: Number, required: true },
    title: { type: String, required: true },
    coverUrl: { type: String },
    rating: { type: Number, default: null, min: 0, max: 10 },
    notes: { type: String, default: "", maxlength: NOTES_MAX_LENGTH },
    status: { type: String, enum: [...GAME_STATUSES], default: "playing" },
    addedAt: { type: Date, default: Date.now },
    releaseYear: { type: Number },
  },
  { timestamps: true, collection: config.mongodbCollection }
);

gameSchema.index({ userId: 1, igdbId: 1 }, { unique: true });

export const GameModel = mongoose.model("Game", gameSchema);

function toCoverUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  return getHighResCoverUrl(value);
}

/** Converts a stored Game document to the shared Game shape, tolerating old field names. */
export function toGame(doc: Record<string, unknown>) {
  return {
    _id: doc._id,
    igdbId: doc.igdbId ?? doc.id ?? 0,
    title: doc.title ?? doc.name ?? "Unknown",
    coverUrl: toCoverUrl(doc.coverUrl ?? doc.cover ?? doc.image ?? null),
    rating: doc.rating ?? null,
    notes: (doc.notes ?? doc.description ?? "").toString().slice(0, NOTES_MAX_LENGTH),
    status: isValidGameStatus(doc.status) ? doc.status : "playing",
    releaseYear: doc.releaseYear ?? doc.year ?? null,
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
