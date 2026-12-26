import mongoose from "mongoose";
import { isValidGameStatus } from "../../src/lib/gameStatus.ts";
import { NOTES_MAX_LENGTH, type CollectionStats, type GameStatus } from "../../src/types.ts";
import { GameModel, toGame } from "./gameModel.ts";

export type CollectionErrorCode = "not_found" | "duplicate" | "invalid";

/** The one error the Collection module throws. Its message is ready to show the user. */
export class CollectionError extends Error {
  constructor(
    readonly code: CollectionErrorCode,
    message: string
  ) {
    super(message);
    this.name = "CollectionError";
  }
}

/** Raw list query, as it arrives from the request. */
export interface ListQuery {
  page?: unknown;
  limit?: unknown;
  search?: unknown;
  sort?: unknown;
  order?: unknown;
  status?: unknown;
}

export interface NewGame {
  igdbId?: unknown;
  title?: unknown;
  coverUrl?: unknown;
  releaseYear?: unknown;
  status?: unknown;
}

export interface GameChanges {
  rating?: unknown;
  notes?: unknown;
  status?: unknown;
}

const DUPLICATE_MESSAGE = "This game is already in your collection";

function isDuplicateKeyError(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === 11000);
}

/**
 * Gives every Game saved before Status existed the Status Playing, across all Collections.
 * Idempotent: run at startup, before anything reads Games. Returns how many Games it changed.
 */
export async function migrateMissingStatuses(): Promise<number> {
  const result = await GameModel.collection.updateMany(
    { status: { $exists: false } },
    { $set: { status: "playing" } }
  );
  return result.modifiedCount;
}

/** A handle on one user's Collection. Every operation is scoped to that user. */
export function collectionFor(userId: string) {
  return {
    async list(query: ListQuery) {
      const { page = 1, limit = 10, search = "", sort = "addedAt", order = "desc", status } = query;

      const filter: Record<string, unknown> = { userId };
      if (search) {
        filter.title = { $regex: search, $options: "i" };
      }
      if (status && status !== "all" && isValidGameStatus(status)) {
        filter.status = status;
      }

      const sortObj: Record<string, 1 | -1> = { [sort as string]: order === "desc" ? -1 : 1 };
      const skip = (Number(page) - 1) * Number(limit);

      const docs = await GameModel.find(filter).sort(sortObj).skip(skip).limit(Number(limit)).lean();
      const total = await GameModel.countDocuments(filter);

      return {
        games: docs.map((doc) => toGame(doc as Record<string, unknown>)),
        total,
        pages: Math.ceil(total / Number(limit)),
        currentPage: Number(page),
      };
    },

    async add(game: NewGame) {
      const { igdbId, title, coverUrl, releaseYear, status } = game;

      if (!igdbId || !title) {
        throw new CollectionError("invalid", "igdbId and title are required");
      }
      if (!isValidGameStatus(status)) {
        throw new CollectionError(
          "invalid",
          "Status is required and must be playing, complete, backlog, or dropped"
        );
      }

      const existing = await GameModel.findOne({ userId, igdbId });
      if (existing) {
        throw new CollectionError("duplicate", DUPLICATE_MESSAGE);
      }

      try {
        const doc = await new GameModel({ userId, igdbId, title, coverUrl, releaseYear, status }).save();
        return toGame(doc.toObject() as Record<string, unknown>);
      } catch (error) {
        if (isDuplicateKeyError(error)) {
          throw new CollectionError("duplicate", DUPLICATE_MESSAGE);
        }
        throw error;
      }
    },

    async update(id: string, changes: GameChanges) {
      const { rating, notes, status } = changes;
      const updates: { rating?: number | null; notes?: string; status?: GameStatus } = {};

      if (rating !== undefined) {
        if (rating === null) {
          updates.rating = null;
        } else if (typeof rating === "number" && rating >= 0 && rating <= 10) {
          updates.rating = rating;
        } else {
          throw new CollectionError("invalid", "Rating must be 0–10 or null (not rated)");
        }
      }
      if (notes !== undefined) {
        if (typeof notes !== "string" || notes.length > NOTES_MAX_LENGTH) {
          throw new CollectionError("invalid", `Notes cannot exceed ${NOTES_MAX_LENGTH} characters`);
        }
        updates.notes = notes;
      }
      if (status !== undefined) {
        if (!isValidGameStatus(status)) {
          throw new CollectionError("invalid", "Status must be playing, complete, backlog, or dropped");
        }
        updates.status = status;
      }

      const doc = await GameModel.findOneAndUpdate(
        { _id: id, userId },
        { $set: updates },
        { returnDocument: "after", runValidators: true }
      );
      if (!doc) {
        throw new CollectionError("not_found", "Game not found");
      }
      return toGame(doc.toObject() as Record<string, unknown>);
    },

    async remove(id: string): Promise<void> {
      const doc = await GameModel.findOneAndDelete({ _id: id, userId });
      if (!doc) {
        throw new CollectionError("not_found", "Game not found");
      }
    },

    async stats(): Promise<CollectionStats> {
      const match = { userId: new mongoose.Types.ObjectId(userId) };
      const ratedMatch = { ...match, rating: { $ne: null, $gte: 0, $lte: 10 } };

      const [totalGames, statusAgg, ratingAgg, topRated, bottomRated, withNotesCount] = await Promise.all([
        GameModel.countDocuments(match),
        GameModel.aggregate([
          { $match: match },
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ]),
        GameModel.aggregate([
          { $match: ratedMatch },
          { $group: { _id: null, averageRating: { $avg: "$rating" }, count: { $sum: 1 } } },
        ]),
        GameModel.findOne(ratedMatch).sort({ rating: -1, title: 1 }).select("title rating").lean(),
        GameModel.findOne(ratedMatch).sort({ rating: 1, title: 1 }).select("title rating").lean(),
        GameModel.countDocuments({ ...match, notes: { $regex: /\S/ } }),
      ]);

      const byStatus: Record<GameStatus, number> = { playing: 0, complete: 0, backlog: 0, dropped: 0 };
      for (const row of statusAgg) {
        const status: unknown = row._id;
        if (isValidGameStatus(status)) {
          byStatus[status] = row.count as number;
        }
      }

      const ratedCount: number = ratingAgg[0]?.count ?? 0;
      const averageRating =
        ratedCount > 0 ? Math.round((ratingAgg[0].averageRating as number) * 10) / 10 : null;

      return {
        totalGames,
        byStatus,
        ratedCount,
        unratedCount: totalGames - ratedCount,
        averageRating,
        topRated: topRated ? { title: topRated.title as string, rating: topRated.rating as number } : null,
        bottomRated: bottomRated
          ? { title: bottomRated.title as string, rating: bottomRated.rating as number }
          : null,
        withNotesCount,
      };
    },
  };
}

export type Collection = ReturnType<typeof collectionFor>;
