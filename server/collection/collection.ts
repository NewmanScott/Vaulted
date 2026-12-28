import mongoose from "mongoose";
import { NOT_RATED_LABEL } from "../../src/lib/format.ts";
import { datesAfterStatusChange, daysBetween, isCalendarDay } from "../../src/lib/gameDates.ts";
import { isValidGameStatus, STATUS_OPTIONS } from "../../src/lib/gameStatus.ts";
import { isRated } from "../../src/lib/rating.ts";
import {
  DEFAULT_PAGE_SIZE,
  NOTES_MAX_LENGTH,
  PAGE_SIZES,
  RATING_MAX,
  RATING_MIN,
  SORT_OPTIONS,
  SORT_ORDERS,
  type BreakdownRow,
  type CatalogTag,
  type CollectionQuery,
  type CollectionStats,
  type FilterChoices,
  type GameDates,
  type GameStatus,
  type YearInReview,
  type YearSummary,
} from "../../src/types.ts";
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
  platform?: unknown;
  genre?: unknown;
}

/** Raw suggestion query, as it arrives from the request. */
export interface SuggestionQuery {
  /** "longest" for the earliest added first; anything else is random. */
  mode?: unknown;
  /** The id of the Game just shown, to suggest a different one. */
  after?: unknown;
  /** Comma-separated ids never to suggest: Games in their Undo window, which are still stored. */
  exclude?: unknown;
}

export interface NewGame {
  igdbId?: unknown;
  title?: unknown;
  coverUrl?: unknown;
  releaseYear?: unknown;
  /** Left out, either list is empty. */
  genres?: unknown;
  platforms?: unknown;
  status?: unknown;
  /** The day it is where the player is, for the dates a Status sets. Without it they stay empty. */
  today?: unknown;
}

export interface GameChanges {
  rating?: unknown;
  notes?: unknown;
  status?: unknown;
  /** The Catalog id of one of the platforms the Game is available on; null clears it. */
  platformId?: unknown;
  /** A date sent here is saved as sent, over what the Status change would set; null clears it. */
  startedOn?: unknown;
  finishedOn?: unknown;
  /** The day it is where the player is, for the dates a Status change sets. Without it they stay as they are. */
  today?: unknown;
}

/** The value if it is one of the allowed ones, otherwise the fallback. */
function oneOf<T>(allowed: readonly T[], value: unknown, fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

/** Escapes every regex metacharacter, so the text matches itself literally. */
function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** A Catalog id as a query string carries it, or null when it isn't one. */
function catalogIdFrom(value: unknown): number | null {
  const id = Number(value);
  return isCatalogId(id) ? id : null;
}

/** Turns a raw list query into one that is always safe to run: anything unrecognised becomes its default. */
function normaliseListQuery(query: ListQuery): CollectionQuery {
  const page = Math.floor(Number(query.page));
  return {
    sort: oneOf(SORT_OPTIONS, query.sort, "addedAt"),
    order: oneOf(SORT_ORDERS, query.order, "desc"),
    page: Number.isFinite(page) && page >= 1 ? page : 1,
    limit: oneOf(PAGE_SIZES, Number(query.limit), DEFAULT_PAGE_SIZE),
    search: typeof query.search === "string" ? query.search : "",
    status: isValidGameStatus(query.status) ? query.status : "all",
    platform: catalogIdFrom(query.platform),
    genre: catalogIdFrom(query.genre),
  };
}

/** A Rating is a whole number from 0 to 10; Not rated is stored as null. */
function isRating(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= RATING_MIN && (value as number) <= RATING_MAX;
}

/** A Catalog id is a positive whole number. */
export function isCatalogId(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) > 0;
}

const statusLabels = STATUS_OPTIONS.map((option) => option.label);

const RATING_MESSAGE = `Rating must be a whole number from ${RATING_MIN} to ${RATING_MAX}, or ${NOT_RATED_LABEL}`;
const STATUS_MESSAGE = `Status must be ${statusLabels.slice(0, -1).join(", ")} or ${statusLabels.at(-1)}`;
const PLATFORM_MESSAGE = "Platform must be one this game is available on";
const DATE_ORDER_MESSAGE = "Finished can't be before Started";
/** More than any one Catalog search answers. */
export const MAX_STATUS_LOOKUP = 100;

const NOT_FOUND_MESSAGE = "Game not found";
const DUPLICATE_MESSAGE = "This game is already in your collection";

/** Every stored Game id is an ObjectId, so a malformed id names no Game: report it as not found before querying. */
function assertCouldBeGameId(id: string): void {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw new CollectionError("not_found", NOT_FOUND_MESSAGE);
  }
}

function assertCalendarDay(label: string, value: unknown): asserts value is string {
  if (!isCalendarDay(value)) {
    throw new CollectionError("invalid", `${label} must be a valid date`);
  }
}

/** Checks a list of Genres or platforms from the Catalog, keeping only each one's id and name. */
function parseCatalogTags(label: string, value: unknown): CatalogTag[] {
  if (value === undefined) return [];
  const isTag = (tag: Partial<CatalogTag> | null) =>
    isCatalogId(tag?.id) && typeof tag?.name === "string" && Boolean(tag.name.trim());
  if (!Array.isArray(value) || !value.every(isTag)) {
    throw new CollectionError("invalid", `${label} must be a list of Catalog ids and names`);
  }
  return value.map(({ id, name }) => ({ id, name }));
}

function isDuplicateKeyError(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === 11000);
}

function toOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Counts and averages one user's Games by the Catalog tags the `tags` expression gives for each. */
async function breakdownBy(userId: mongoose.Types.ObjectId, tags: object | string): Promise<BreakdownRow[]> {
  const rows = await GameModel.aggregate<BreakdownRow>([
    { $match: { userId } },
    // Oldest first, so $last names a renamed tag as the Game added last does.
    { $sort: { _id: 1 } },
    // $setUnion drops a tag listed twice, which would count its Game twice.
    { $project: { rating: 1, tag: { $setUnion: [tags] } } },
    { $unwind: { path: "$tag", preserveNullAndEmptyArrays: true } },
    {
      $group: {
        _id: { $ifNull: ["$tag.id", null] },
        name: { $last: "$tag.name" },
        count: { $sum: 1 },
        averageRating: {
          $avg: {
            $cond: [
              { $and: [{ $gte: ["$rating", RATING_MIN] }, { $lte: ["$rating", RATING_MAX] }] },
              "$rating",
              null,
            ],
          },
        },
      },
    },
    { $project: { _id: 0, id: "$_id", name: { $ifNull: ["$name", "Not set"] }, count: 1, averageRating: 1 } },
  ]);
  return rows
    .map((row) => ({ ...row, averageRating: row.averageRating === null ? null : toOneDecimal(row.averageRating) }))
    .sort(
      (a, b) =>
        Number(a.id === null) - Number(b.id === null) || b.count - a.count || a.name.localeCompare(b.name)
    );
}

/** A handle on one user's Collection. Every operation is scoped to that user. */
export function collectionFor(userId: string) {
  return {
    async list(query: ListQuery) {
      const { sort, order, page, limit, search, status, platform, genre } = normaliseListQuery(query);

      const filter: Record<string, unknown> = { userId };
      if (search) {
        filter.title = { $regex: escapeRegex(search), $options: "i" };
      }
      if (status !== "all") {
        filter.status = status;
      }
      if (platform) filter.platformId = platform;
      if (genre) filter["genres.id"] = genre;

      // _id breaks ties (Games added in the same millisecond) in the same direction, so pages never overlap.
      const direction = order === "desc" ? -1 : 1;
      const sortObj: Record<string, 1 | -1> = { [sort]: direction, _id: direction };
      const skip = (page - 1) * limit;

      const docs = await GameModel.find(filter).sort(sortObj).skip(skip).limit(limit).lean();
      const total = await GameModel.countDocuments(filter);

      return {
        games: docs.map((doc) => toGame(doc as Record<string, unknown>)),
        total,
        pages: Math.ceil(total / limit),
        currentPage: page,
      };
    },

    /** The whole Collection, earliest added first. */
    async everyGame() {
      const docs = await GameModel.find({ userId }).sort({ addedAt: 1, _id: 1 }).lean();
      return docs.map((doc) => toGame(doc as Record<string, unknown>));
    },

    /** What the Collection can be filtered by: the Platforms its player chose, and every Genre of its Games. */
    async filterChoices(): Promise<FilterChoices> {
      const docs = await GameModel.find({ userId }).select("genres availablePlatforms platformId").lean();
      const games = docs.map((doc) => toGame(doc as Record<string, unknown>));
      const byName = (tags: CatalogTag[]) =>
        [...new Map(tags.map(({ id, name }) => [id, { id, name }])).values()].sort((a, b) => a.name.localeCompare(b.name));
      return {
        platforms: byName(
          games.flatMap(({ availablePlatforms, platformId }) => availablePlatforms.filter(({ id }) => id === platformId))
        ),
        genres: byName(games.flatMap(({ genres }) => genres)),
      };
    },

    /** One Game from the whole Backlog. The one just shown comes back only when there is no other. */
    async suggest({ mode, after, exclude }: SuggestionQuery) {
      const backlog = { userId, status: "backlog" } as const;
      const excluded = typeof exclude === "string" ? exclude.split(",") : [];

      for (;;) {
        // _id breaks ties, so Games added in the same millisecond keep one order.
        const docs = await GameModel.find(backlog).sort({ addedAt: 1, _id: 1 }).select("_id").lean();
        const ids = docs.map((doc) => String(doc._id)).filter((id) => !excluded.includes(id));
        if (ids.length === 0) return { game: null, hasAnother: false };

        const others = ids.length > 1 ? ids.filter((id) => id !== after) : ids;
        const id =
          mode === "longest"
            ? ids[(ids.indexOf(String(after)) + 1) % ids.length]
            : others[Math.floor(Math.random() * others.length)];

        const doc = await GameModel.findOne({ ...backlog, _id: id }).lean();
        // Null when the Game left the Backlog since the ids were read: pick again.
        if (doc) return { game: toGame(doc as Record<string, unknown>), hasAnother: ids.length > 1 };
      }
    },

    async add(game: NewGame) {
      const { igdbId, title, coverUrl, releaseYear, status, today } = game;

      if (!isCatalogId(igdbId) || typeof title !== "string" || !title.trim()) {
        throw new CollectionError("invalid", "A Catalog id and a title are required");
      }
      if (!isValidGameStatus(status)) {
        throw new CollectionError("invalid", STATUS_MESSAGE);
      }
      if (today !== undefined) assertCalendarDay("Today", today);
      const genres = parseCatalogTags("Genres", game.genres);
      const availablePlatforms = parseCatalogTags("Available platforms", game.platforms);

      const existing = await GameModel.findOne({ userId, igdbId });
      if (existing) {
        throw new CollectionError("duplicate", DUPLICATE_MESSAGE);
      }

      try {
        const doc = await new GameModel({
          userId,
          igdbId,
          title: title.trim(),
          coverUrl,
          releaseYear,
          genres,
          availablePlatforms,
          platformId: availablePlatforms.length === 1 ? availablePlatforms[0].id : null,
          status,
          // Only Started: a Game added straight to Complete was finished on some day we don't know.
          startedOn: status === "playing" ? (today ?? null) : null,
        }).save();
        return toGame(doc.toObject() as Record<string, unknown>);
      } catch (error) {
        if (isDuplicateKeyError(error)) {
          throw new CollectionError("duplicate", DUPLICATE_MESSAGE);
        }
        throw error;
      }
    },

    /**
     * The Status of each of these Catalog ids that is already in the Collection; ids not in it are left out.
     * Anything that isn't a Catalog id is ignored, and at most MAX_STATUS_LOOKUP ids are looked up.
     */
    async statusesOf(igdbIds: readonly unknown[]): Promise<{ igdbId: number; status: GameStatus }[]> {
      const ids = igdbIds.filter(isCatalogId).slice(0, MAX_STATUS_LOOKUP);
      if (ids.length === 0) return [];
      const docs = await GameModel.find({ userId, igdbId: { $in: ids } }).select("igdbId status").lean();
      return docs.map((doc) => ({ igdbId: doc.igdbId as number, status: doc.status as GameStatus }));
    },

    async update(id: string, changes: GameChanges) {
      assertCouldBeGameId(id);
      const { rating, notes, status, platformId, startedOn, finishedOn, today } = changes;
      const updates: { rating?: number | null; notes?: string; status?: GameStatus; platformId?: number | null } = {};
      const sentDates: Partial<GameDates> = {};

      if (rating !== undefined) {
        if (rating === null) {
          updates.rating = null;
        } else if (isRating(rating)) {
          updates.rating = rating;
        } else {
          throw new CollectionError("invalid", RATING_MESSAGE);
        }
      }
      if (notes !== undefined) {
        if (typeof notes !== "string") {
          throw new CollectionError("invalid", "Notes must be text");
        }
        if (notes.length > NOTES_MAX_LENGTH) {
          throw new CollectionError("invalid", `Notes cannot exceed ${NOTES_MAX_LENGTH} characters`);
        }
        updates.notes = notes;
      }
      if (status !== undefined) {
        if (!isValidGameStatus(status)) {
          throw new CollectionError("invalid", STATUS_MESSAGE);
        }
        updates.status = status;
      }
      if (startedOn !== undefined) {
        if (startedOn !== null) assertCalendarDay("Started", startedOn);
        sentDates.startedOn = startedOn;
      }
      if (finishedOn !== undefined) {
        if (finishedOn !== null) assertCalendarDay("Finished", finishedOn);
        sentDates.finishedOn = finishedOn;
      }
      if (today !== undefined) assertCalendarDay("Today", today);

      // The dates depend on the Status being left, so the write only lands if the Game still has the
      // Status and dates read here. If another change got in first, this reads again and starts over.
      for (;;) {
        const stored = await GameModel.findOne({ _id: id, userId }).lean();
        if (!stored) {
          throw new CollectionError("not_found", NOT_FOUND_MESSAGE);
        }
        const current = toGame(stored as Record<string, unknown>);
        if (platformId !== undefined) {
          const platform = current.availablePlatforms.find(({ id }) => id === platformId);
          if (platformId !== null && !platform) throw new CollectionError("invalid", PLATFORM_MESSAGE);
          updates.platformId = platform?.id ?? null;
        }
        const dates = {
          ...datesAfterStatusChange(current, updates.status ?? current.status, today ?? null),
          ...sentDates,
        };
        if (dates.startedOn && dates.finishedOn && dates.finishedOn < dates.startedOn) {
          throw new CollectionError("invalid", DATE_ORDER_MESSAGE);
        }

        const doc = await GameModel.findOneAndUpdate(
          {
            _id: id,
            userId,
            status: current.status ?? null,
            startedOn: current.startedOn,
            finishedOn: current.finishedOn,
          },
          { $set: { ...updates, ...dates } },
          { returnDocument: "after", runValidators: true }
        );
        if (doc) return toGame(doc.toObject() as Record<string, unknown>);
      }
    },

    async remove(id: string): Promise<void> {
      assertCouldBeGameId(id);
      const doc = await GameModel.findOneAndDelete({ _id: id, userId });
      if (!doc) {
        throw new CollectionError("not_found", NOT_FOUND_MESSAGE);
      }
    },

    async stats(): Promise<CollectionStats> {
      const match = { userId: new mongoose.Types.ObjectId(userId) };
      const ratedMatch = { ...match, rating: { $ne: null, $gte: 0, $lte: 10 } };

      const [totalGames, statusAgg, ratingAgg, topRated, bottomRated, withNotesCount, byPlatform, byGenre] = await Promise.all([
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
        breakdownBy(match.userId, {
          $filter: { input: "$availablePlatforms", cond: { $eq: ["$$this.id", "$platformId"] } },
        }),
        breakdownBy(match.userId, "$genres"),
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
        ratedCount > 0 ? toOneDecimal(ratingAgg[0].averageRating as number) : null;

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
        byPlatform,
        byGenre,
      };
    },

    /** Every year with a finished Game. Only Complete Games count: any other Status may still hold a Finished date. */
    async yearInReview(): Promise<YearInReview> {
      const complete = { userId, status: "complete" } as const;
      const [games, undatedCount] = await Promise.all([
        GameModel.find({ ...complete, finishedOn: { $ne: null } })
          .sort({ rating: -1, title: 1 })
          .select("title rating startedOn finishedOn")
          .lean(),
        GameModel.countDocuments({ ...complete, finishedOn: null }),
      ]);

      const years = new Map<string, YearSummary & { days: number[] }>();
      for (const { title, rating, startedOn, finishedOn } of games) {
        const [year, month] = finishedOn!.split("-");
        const summary = years.get(year) ?? {
          year,
          total: 0,
          byMonth: Array<number>(12).fill(0),
          topRated: [],
          averageDays: null,
          days: [],
        };
        years.set(year, summary);
        summary.total++;
        summary.byMonth[Number(month) - 1]++;
        // Games arrive best first, so the first five rated ones are the highest.
        if (isRated(rating) && summary.topRated.length < 5) summary.topRated.push({ title, rating });
        if (startedOn) summary.days.push(daysBetween(startedOn, finishedOn!));
      }

      return {
        years: [...years.values()]
          .sort((a, b) => b.year.localeCompare(a.year))
          .map(({ days, ...summary }) => ({
            ...summary,
            averageDays: days.length
              ? toOneDecimal(days.reduce((sum, count) => sum + count, 0) / days.length)
              : null,
          })),
        undatedCount,
      };
    },
  };
}

export type Collection = ReturnType<typeof collectionFor>;
