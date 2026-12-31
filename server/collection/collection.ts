import mongoose from "mongoose";
import { NOT_RATED_LABEL } from "../../src/lib/format.ts";
import { datesAfterStatusChange, daysBetween, isCalendarDay, isTimestamp } from "../../src/lib/gameDates.ts";
import { isValidGameStatus, STATUS_OPTIONS } from "../../src/lib/gameStatus.ts";
import { isRated } from "../../src/lib/rating.ts";
import {
  DEFAULT_PAGE_SIZE,
  MAX_STATUS_LOOKUP,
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
  type DecadeCount,
  type FilterChoices,
  type GameDates,
  type GameStatus,
  type ImportResult,
  type MonthCounts,
  type TimedGame,
  type TitleTotals,
  type WaitingGame,
  type YearInReview,
  type YearSummary,
} from "../../src/types.ts";
import { isCatalogId, type CatalogResult } from "../catalog/catalog.ts";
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

/** Raw Stats query, as it arrives from the request. */
export interface StatsQuery {
  /** The player's, as an IANA name: it decides which month a Game was added in, and what year it is now. */
  timeZone?: unknown;
  /** Comma-separated ids to leave out of the Games waiting longest: those in their Undo window. All else counts them. */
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

const statusLabels = STATUS_OPTIONS.map((option) => option.label);

const RATING_MESSAGE = `Rating must be a whole number from ${RATING_MIN} to ${RATING_MAX}, or ${NOT_RATED_LABEL}`;
const STATUS_MESSAGE = `Status must be ${statusLabels.slice(0, -1).join(", ")} or ${statusLabels.at(-1)}`;
const PLATFORM_MESSAGE = "Platform must be one this game is available on";
const DATE_ORDER_MESSAGE = "Finished can't be before Started";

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

function assertRatingOrNull(value: unknown): asserts value is number | null {
  if (value !== null && !isRating(value)) {
    throw new CollectionError("invalid", RATING_MESSAGE);
  }
}

function assertNotes(value: unknown): asserts value is string {
  if (typeof value !== "string") {
    throw new CollectionError("invalid", "Notes must be text");
  }
  if (value.length > NOTES_MAX_LENGTH) {
    throw new CollectionError("invalid", `Notes cannot exceed ${NOTES_MAX_LENGTH} characters`);
  }
}

function assertDateOrder({ startedOn, finishedOn }: GameDates): void {
  if (startedOn && finishedOn && finishedOn < startedOn) {
    throw new CollectionError("invalid", DATE_ORDER_MESSAGE);
  }
}

/** The Platform a Game gets when none was chosen: the only one there is, if there is only one. */
function defaultPlatformId(availablePlatforms: CatalogTag[]): number | null {
  return availablePlatforms.length === 1 ? availablePlatforms[0].id : null;
}

/** Checks one raw Game to import, and gives what to store for it. */
function parseImportedGame(raw: Record<string, unknown>, title: CatalogResult) {
  const { status, rating = null, notes = "", startedOn = null, finishedOn = null, platformId, addedAt } = raw;
  if (!isValidGameStatus(status)) throw new CollectionError("invalid", STATUS_MESSAGE);
  assertRatingOrNull(rating);
  assertNotes(notes);
  if (startedOn !== null) assertCalendarDay("Started", startedOn);
  if (finishedOn !== null) assertCalendarDay("Finished", finishedOn);
  assertDateOrder({ startedOn, finishedOn });
  if (platformId !== undefined && platformId !== null && !title.platforms.some(({ id }) => id === platformId)) {
    throw new CollectionError("invalid", PLATFORM_MESSAGE);
  }
  if (addedAt !== undefined && !isTimestamp(addedAt)) {
    throw new CollectionError("invalid", "Date added must be a valid date and time");
  }
  const now = new Date();
  return {
    title: title.title,
    coverUrl: title.coverUrl,
    releaseYear: title.releaseYear,
    genres: title.genres,
    availablePlatforms: title.platforms,
    platformId: platformId === undefined ? defaultPlatformId(title.platforms) : (platformId as number | null),
    status,
    rating,
    notes,
    startedOn,
    finishedOn,
    addedAt: addedAt === undefined ? now : new Date(addedAt),
    createdAt: now,
    updatedAt: now,
  };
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

/** An aggregation condition: whether a stored Game has a valid Rating. */
const HAS_RATING = { $and: [{ $gte: ["$rating", RATING_MIN] }, { $lte: ["$rating", RATING_MAX] }] };

/** Turns counts grouped by Status into one for each of the four. */
function countsByStatus(rows: { _id: unknown; count: number }[]): Record<GameStatus, number> {
  const byStatus: Record<GameStatus, number> = { playing: 0, complete: 0, backlog: 0, dropped: 0 };
  for (const { _id: status, count } of rows) {
    if (isValidGameStatus(status)) byStatus[status] = count;
  }
  return byStatus;
}

/** Below this, an average would give away a player's own Rating, or nearly. */
const MIN_RATINGS_FOR_AVERAGE = 3;

/** What every player has made of one Catalog title. The only read here that isn't scoped to one user. */
export async function titleTotals(igdbId: number): Promise<TitleTotals> {
  const rows = await GameModel.aggregate<{ _id: unknown; count: number; ratedCount: number; ratingSum: number }>([
    { $match: { igdbId } },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
        ratedCount: { $sum: { $cond: [HAS_RATING, 1, 0] } },
        ratingSum: { $sum: { $cond: [HAS_RATING, "$rating", 0] } },
      },
    },
  ]);
  const total = (field: "count" | "ratedCount" | "ratingSum") => rows.reduce((sum, row) => sum + row[field], 0);
  const ratedCount = total("ratedCount");
  return {
    playerCount: total("count"),
    byStatus: countsByStatus(rows),
    ratedCount,
    averageRating: ratedCount >= MIN_RATINGS_FOR_AVERAGE ? toOneDecimal(total("ratingSum") / ratedCount) : null,
  };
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
        ratedCount: { $sum: { $cond: [HAS_RATING, 1, 0] } },
        averageRating: { $avg: { $cond: [HAS_RATING, "$rating", null] } },
      },
    },
    { $project: { _id: 0, id: "$_id", name: { $ifNull: ["$name", "Not set"] }, count: 1, ratedCount: 1, averageRating: 1 } },
  ]);
  return rows
    .map((row) => ({ ...row, averageRating: row.averageRating === null ? null : toOneDecimal(row.averageRating) }))
    .sort(
      (a, b) =>
        Number(a.id === null) - Number(b.id === null) || b.count - a.count || a.name.localeCompare(b.name)
    );
}

/** Writes a moment as the YYYY-MM it is in a time zone, or in UTC when the zone isn't one. */
function monthFormat(timeZone: unknown): Intl.DateTimeFormat {
  // Swedish writes a month as YYYY-MM.
  const inZone = (zone: string) => new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", timeZone: zone });
  try {
    return inZone(String(timeZone));
  } catch {
    return inZone("UTC");
  }
}

/** Games added and finished in each of the last 12 months, and finished this year, as the player's time zone has them. */
async function countsByDate(
  userId: string,
  timeZone: unknown,
  now: Date
): Promise<Pick<CollectionStats, "byMonth" | "finishedThisYear" | "undatedCount">> {
  const games = await GameModel.find({ userId }).select("addedAt createdAt status finishedOn").lean();
  const format = monthFormat(timeZone);
  const [year, month] = format.format(now).split("-").map(Number);
  const months = new Map<string, MonthCounts>();
  for (let back = 11; back >= 0; back--) {
    const key = new Date(Date.UTC(year, month - 1 - back)).toISOString().slice(0, 7);
    months.set(key, { month: key, added: 0, finished: 0 });
  }

  let finishedThisYear = 0;
  let undatedCount = 0;
  for (const { addedAt, createdAt, status, finishedOn } of games) {
    // A Game saved long ago can have only the day its record was created, or neither.
    const added = addedAt ?? createdAt;
    const addedIn = added && months.get(format.format(added));
    if (addedIn) addedIn.added++;
    if (status !== "complete") continue;
    if (!finishedOn) undatedCount++;
    if (finishedOn?.startsWith(`${year}-`)) finishedThisYear++;
    const finishedIn = finishedOn && months.get(finishedOn.slice(0, 7));
    if (finishedIn) finishedIn.finished++;
  }
  return { byMonth: [...months.values()], finishedThisYear, undatedCount };
}

/** Whether a stored release year can be one. It comes from the client, and must not make the list of decades endless. */
const isReleaseYear = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 1900 && (value as number) < 2100;

/** Games released in each decade, from the oldest Game's to the newest's. */
async function countsByDecade(
  userId: mongoose.Types.ObjectId
): Promise<Pick<CollectionStats, "byDecade" | "noReleaseYearCount">> {
  const rows = await GameModel.aggregate<{ _id: unknown; count: number }>([
    { $match: { userId } },
    // A Game saved long ago can have it as `year`.
    { $group: { _id: { $ifNull: ["$releaseYear", "$year"] }, count: { $sum: 1 } } },
  ]);
  const counts = new Map<number, number>();
  let noReleaseYearCount = 0;
  for (const { _id: year, count } of rows) {
    if (!isReleaseYear(year)) {
      noReleaseYearCount += count;
      continue;
    }
    const decade = year - (year % 10);
    counts.set(decade, (counts.get(decade) ?? 0) + count);
  }
  const byDecade: DecadeCount[] = [];
  // With no release years this runs from Infinity to -Infinity, so not at all.
  const newest = Math.max(...counts.keys());
  for (let decade = Math.min(...counts.keys()); decade <= newest; decade += 10) {
    byDecade.push({ decade, count: counts.get(decade) ?? 0 });
  }
  return { byDecade, noReleaseYearCount };
}

/** One user's Backlog without the Games in `exclude`, a comma-separated list of ids: the longest wait first. */
function backlogByWait(userId: string, exclude: unknown) {
  // Anything that isn't an id names no Game, and the query would throw on it.
  const excluded = typeof exclude === "string" ? exclude.split(",").filter((id) => mongoose.isObjectIdOrHexString(id)) : [];
  // _id breaks ties, so Games added in the same millisecond keep one order.
  return GameModel.find({ userId, status: "backlog", _id: { $nin: excluded } }).sort({ addedAt: 1, _id: 1 });
}

/** The few Backlog Games added the longest ago. */
async function gamesWaitingLongest(userId: string, exclude: unknown): Promise<WaitingGame[]> {
  const docs = await backlogByWait(userId, exclude).limit(3).lean();
  return docs.map((doc) => {
    const { igdbId, title, coverUrl, addedAt } = toGame(doc as Record<string, unknown>);
    return {
      igdbId: igdbId as number,
      title: title as string,
      coverUrl,
      addedAt: (addedAt as Date | null | undefined)?.toISOString() ?? null,
    };
  });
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
      for (;;) {
        const docs = await backlogByWait(userId, exclude).select("_id").lean();
        const ids = docs.map((doc) => String(doc._id));
        if (ids.length === 0) return { game: null, hasAnother: false };

        const others = ids.length > 1 ? ids.filter((id) => id !== after) : ids;
        const id =
          mode === "longest"
            ? ids[(ids.indexOf(String(after)) + 1) % ids.length]
            : others[Math.floor(Math.random() * others.length)];

        const doc = await GameModel.findOne({ userId, status: "backlog", _id: id }).lean();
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
          platformId: defaultPlatformId(availablePlatforms),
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
     * Adds many Games at once, answering for each in order. `titles` are the Catalog's for their ids.
     * A Game already in the Collection is skipped and never changed; one with a bad value fails alone.
     */
    async importGames(games: readonly unknown[], titles: readonly CatalogResult[]): Promise<ImportResult[]> {
      const titleById = new Map(titles.map((title) => [title.igdbId, title]));
      const toStore: { index: number; igdbId: number; game: ReturnType<typeof parseImportedGame> }[] = [];

      const results = games.map((raw, index): ImportResult => {
        const game = (raw ?? {}) as Record<string, unknown>;
        const igdbId = isCatalogId(game.igdbId) ? game.igdbId : null;
        const title = igdbId && titleById.get(igdbId);
        if (!igdbId || !title) return { igdbId, outcome: "failed", error: "This title isn't in the Catalog" };
        try {
          toStore.push({ index, igdbId, game: parseImportedGame(game, title) });
          return { igdbId, outcome: "skipped" };
        } catch (error) {
          if (!(error instanceof CollectionError)) throw error;
          return { igdbId, outcome: "failed", error: error.message };
        }
      });
      if (toStore.length === 0) return results;

      // $setOnInsert writes only when the title isn't in the Collection yet, however recently it got there.
      const { upsertedIds } = await GameModel.bulkWrite(
        toStore.map(({ igdbId, game }) => ({
          updateOne: {
            filter: { userId, igdbId },
            // Mongoose types stored lists as its own array class, which plain tags are cast to.
            update: { $setOnInsert: game as object },
            upsert: true,
            // Mongoose would set updatedAt on a Game that is already there.
            timestamps: false,
          },
        }))
      );
      for (const position of Object.keys(upsertedIds)) {
        results[toStore[Number(position)].index].outcome = "added";
      }
      return results;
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

    /** The Game for this Catalog id, or null when it isn't in the Collection. */
    async gameOfTitle(igdbId: number) {
      if (!isCatalogId(igdbId)) return null;
      const doc = await GameModel.findOne({ userId, igdbId }).lean();
      return doc && toGame(doc as Record<string, unknown>);
    },

    async update(id: string, changes: GameChanges) {
      assertCouldBeGameId(id);
      const { rating, notes, status, platformId, startedOn, finishedOn, today } = changes;
      const updates: { rating?: number | null; notes?: string; status?: GameStatus; platformId?: number | null } = {};
      const sentDates: Partial<GameDates> = {};

      if (rating !== undefined) {
        assertRatingOrNull(rating);
        updates.rating = rating;
      }
      if (notes !== undefined) {
        assertNotes(notes);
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
        assertDateOrder(dates);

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

    /** Deletes every Game, for good. */
    async clear(): Promise<void> {
      await GameModel.deleteMany({ userId });
    },

    async stats({ timeZone, exclude }: StatsQuery = {}, now: Date = new Date()): Promise<CollectionStats> {
      const match = { userId: new mongoose.Types.ObjectId(userId) };
      const ratedMatch = { ...match, rating: { $ne: null, $gte: 0, $lte: 10 } };

      const [
        totalGames,
        statusAgg,
        ratingRows,
        topRated,
        bottomRated,
        byPlatform,
        byGenre,
        months,
        decades,
        waitingLongest,
      ] = await Promise.all([
        GameModel.countDocuments(match),
        GameModel.aggregate([
          { $match: match },
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ]),
        GameModel.aggregate<{ _id: number; count: number }>([
          { $match: ratedMatch },
          { $group: { _id: "$rating", count: { $sum: 1 } } },
        ]),
        GameModel.findOne(ratedMatch).sort({ rating: -1, title: 1 }).select("title rating").lean(),
        GameModel.findOne(ratedMatch).sort({ rating: 1, title: 1 }).select("title rating").lean(),
        breakdownBy(match.userId, {
          $filter: { input: "$availablePlatforms", cond: { $eq: ["$$this.id", "$platformId"] } },
        }),
        breakdownBy(match.userId, "$genres"),
        countsByDate(userId, timeZone, now),
        countsByDecade(match.userId),
        gamesWaitingLongest(userId, exclude),
      ]);

      const byRating = Array<number>(RATING_MAX + 1).fill(0);
      let ratedCount = 0;
      let ratingSum = 0;
      for (const { _id: rating, count } of ratingRows) {
        // Rounded, since a Rating saved long ago can be a fraction.
        byRating[Math.round(rating)] += count;
        ratedCount += count;
        ratingSum += rating * count;
      }

      const byStatus = countsByStatus(statusAgg);
      const ended = byStatus.complete + byStatus.dropped;

      return {
        totalGames,
        byStatus,
        completionRate: ended > 0 ? Math.round((byStatus.complete / ended) * 100) : null,
        ratedCount,
        unratedCount: totalGames - ratedCount,
        averageRating: ratedCount > 0 ? toOneDecimal(ratingSum / ratedCount) : null,
        byRating,
        topRated: topRated ? { title: topRated.title as string, rating: topRated.rating as number } : null,
        bottomRated: bottomRated
          ? { title: bottomRated.title as string, rating: bottomRated.rating as number }
          : null,
        byPlatform,
        byGenre,
        ...months,
        ...decades,
        waitingLongest,
      };
    },

    /** Every year with a finished Game. Only Complete Games count: any other Status may still hold a Finished date. */
    async yearInReview(): Promise<YearInReview> {
      const complete = { userId, status: "complete" } as const;
      const [games, undatedCount] = await Promise.all([
        GameModel.find({ ...complete, finishedOn: { $ne: null } })
          .sort({ rating: -1, title: 1 })
          .select("igdbId title rating startedOn finishedOn")
          .lean(),
        GameModel.countDocuments({ ...complete, finishedOn: null }),
      ]);

      const years = new Map<string, YearSummary & { timed: TimedGame[] }>();
      for (const { igdbId, title, rating, startedOn, finishedOn } of games) {
        const [year, month] = finishedOn!.split("-");
        const summary = years.get(year) ?? {
          year,
          total: 0,
          byMonth: Array<number>(12).fill(0),
          topRated: [],
          averageDays: null,
          fastest: null,
          slowest: null,
          timed: [],
        };
        years.set(year, summary);
        summary.total++;
        summary.byMonth[Number(month) - 1]++;
        // Games arrive best first, so the first five rated ones are the highest.
        if (isRated(rating) && summary.topRated.length < 5) summary.topRated.push({ title, rating });
        if (startedOn) summary.timed.push({ igdbId, title, days: daysBetween(startedOn, finishedOn!) });
      }

      return {
        years: [...years.values()]
          .sort((a, b) => b.year.localeCompare(a.year))
          .map(({ timed, ...summary }) => {
            timed.sort((a, b) => a.days - b.days);
            return {
              ...summary,
              averageDays: timed.length
                ? toOneDecimal(timed.reduce((sum, { days }) => sum + days, 0) / timed.length)
                : null,
              fastest: timed[0] ?? null,
              slowest: timed.length > 1 ? timed[timed.length - 1] : null,
            };
          }),
        undatedCount,
      };
    },
  };
}

export type Collection = ReturnType<typeof collectionFor>;
