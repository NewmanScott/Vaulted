import express, { Request, Response, NextFunction } from "express";
import type { Server } from "http";
import path from "path";
import { createServer as createViteServer } from "vite";
import mongoose from "mongoose";
import axios from "axios";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { config, resolveDbName, validateConfig } from "./config/env.ts";
import { AUTH_ERRORS, normalizeUsername, validateLoginInput, validateRegisterInput } from "./src/lib/authValidation.ts";
import { getHighResCoverUrl } from "./src/lib/coverUrl.ts";
import { isValidGameStatus } from "./src/lib/gameStatus.ts";
import { GAME_STATUSES, NOTES_MAX_LENGTH, type GameStatus } from "./src/types.ts";

const app = express();

if (config.isDev) {
  app.use((req, res, next) => {
    const start = Date.now();
    res.on("finish", () => {
      console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - start}ms`);
    });
    next();
  });
}

const PORT = Number(process.env.PORT) || 3000;
const JWT_SECRET = config.jwtSecret;
const COLLECTION_NAME = config.mongodbCollection;

function serverError(error: unknown): string {
  if (config.isDev && error instanceof Error) {
    return error.message;
  }
  return "Something went wrong. Please try again.";
}

interface AuthRequest extends Request {
  userId?: string;
}

function escapeIgdbSearch(query: string): string {
  return query.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function toCoverUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  return getHighResCoverUrl(value);
}

function normalizeGame(doc: Record<string, unknown>) {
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

function serializeUser(user: {
  _id: unknown;
  username: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  dateOfBirth?: Date | null;
}) {
  return {
    id: user._id,
    username: user.username,
    firstName: user.firstName || "",
    lastName: user.lastName || "",
    email: user.email || "",
    dateOfBirth: user.dateOfBirth
      ? user.dateOfBirth.toISOString().slice(0, 10)
      : "",
  };
}

function parseDateOfBirth(value: unknown): Date | null | "invalid" {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return "invalid";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "invalid";
  return date;
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: "Login required" });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET) as { userId: string };
    req.userId = payload.userId;
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired session. Please log in again." });
  }
}

async function getAuthenticatedUser(req: AuthRequest, res: Response) {
  try {
    const user = await User.findById(req.userId).select(
      "username firstName lastName email dateOfBirth"
    );
    if (!user) {
      return res.status(401).json({ error: "User not found" });
    }
    res.json(serializeUser(user));
  } catch (error: unknown) {
    console.error("Profile load error:", error);
    res.status(500).json({ error: serverError(error) });
  }
}

async function connectDatabase() {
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

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    firstName: { type: String, default: "", maxlength: 50 },
    lastName: { type: String, default: "", maxlength: 50 },
    email: { type: String, default: "", maxlength: 120 },
    dateOfBirth: { type: Date, default: null },
  },
  { timestamps: true, collection: "users" }
);

const User = mongoose.model("User", userSchema);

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
  { timestamps: true, collection: COLLECTION_NAME }
);

gameSchema.index({ userId: 1, igdbId: 1 }, { unique: true });

const Game = mongoose.model("Game", gameSchema);

async function ensureGameIndexes() {
  if (mongoose.connection.readyState !== 1) return;

  try {
    await Game.syncIndexes();
    const indexes = await Game.collection.indexes();
    const legacyGlobalIgdbIndex = indexes.find(
      (idx) => idx.name === "igdbId_1" && idx.unique && !idx.key.userId
    );
    if (legacyGlobalIgdbIndex) {
      await Game.collection.dropIndex("igdbId_1");
      console.log("Dropped legacy igdbId unique index — games are scoped per user");
    }
  } catch (err) {
    console.warn("Game index setup:", err);
  }
}

let igdbToken: string | null = null;
let tokenExpiry: number = 0;

async function getIGDBToken() {
  const now = Date.now();
  if (igdbToken && now < tokenExpiry) {
    return igdbToken;
  }

  const clientId = config.igdbClientId;
  const clientSecret = config.igdbClientSecret;

  if (!clientId || !clientSecret) {
    throw new Error("IGDB credentials missing");
  }

  const response = await axios.post(
    `https://id.twitch.tv/oauth2/token?client_id=${clientId}&client_secret=${clientSecret}&grant_type=client_credentials`
  );

  igdbToken = response.data.access_token;
  tokenExpiry = now + (response.data.expires_in * 1000) - 60000;
  return igdbToken;
}

app.use(express.json());

// ——— Auth ———

app.post("/api/auth/register", async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: "Database not connected" });
    }

    const { username, password } = req.body;
    const validationError = validateRegisterInput(
      typeof username === "string" ? username : "",
      typeof password === "string" ? password : ""
    );
    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const normalized = normalizeUsername(username)!;

    const existing = await User.findOne({ username: normalized });
    if (existing) {
      return res.status(409).json({ error: AUTH_ERRORS.usernameTaken });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ username: normalized, passwordHash });

    const token = jwt.sign({ userId: user._id.toString() }, JWT_SECRET, { expiresIn: "7d" });
    res.status(201).json({ token, user: serializeUser(user) });
  } catch (error: unknown) {
    console.error("Register error:", error);
    res.status(500).json({ error: serverError(error) });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: "Database not connected" });
    }

    const { username, password } = req.body;
    const validationError = validateLoginInput(
      typeof username === "string" ? username : "",
      typeof password === "string" ? password : ""
    );
    if (validationError) {
      const status = validationError === AUTH_ERRORS.loginInvalid ? 401 : 400;
      return res.status(status).json({ error: validationError });
    }

    const normalized = normalizeUsername(username)!;
    const user = await User.findOne({ username: normalized });
    if (!user) {
      return res.status(401).json({ error: AUTH_ERRORS.loginInvalid });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: AUTH_ERRORS.loginInvalid });
    }

    const token = jwt.sign({ userId: user._id.toString() }, JWT_SECRET, { expiresIn: "7d" });
    res.json({ token, user: serializeUser(user) });
  } catch (error: unknown) {
    console.error("Login error:", error);
    res.status(500).json({ error: serverError(error) });
  }
});

app.get("/api/auth/me", requireAuth, getAuthenticatedUser);

app.patch("/api/auth/profile", requireAuth, async (req: AuthRequest, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: "Database not connected" });
    }

    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(401).json({ error: "User not found" });
    }

    const { firstName, lastName, email, dateOfBirth } = req.body;

    if (firstName !== undefined) {
      if (typeof firstName !== "string" || firstName.length > 50) {
        return res.status(400).json({ error: "First name must be 50 characters or fewer" });
      }
      user.firstName = firstName.trim();
    }

    if (lastName !== undefined) {
      if (typeof lastName !== "string" || lastName.length > 50) {
        return res.status(400).json({ error: "Last name must be 50 characters or fewer" });
      }
      user.lastName = lastName.trim();
    }

    if (email !== undefined) {
      if (typeof email !== "string" || email.length > 120) {
        return res.status(400).json({ error: "Email must be 120 characters or fewer" });
      }
      const trimmed = email.trim();
      if (trimmed && !isValidEmail(trimmed)) {
        return res.status(400).json({ error: "Invalid email address" });
      }
      user.email = trimmed;
    }

    if (dateOfBirth !== undefined) {
      const parsed = parseDateOfBirth(dateOfBirth);
      if (parsed === "invalid") {
        return res.status(400).json({ error: "Invalid date of birth" });
      }
      user.dateOfBirth = parsed;
    }

    await user.save();
    res.json(serializeUser(user));
  } catch (error: unknown) {
    console.error("Profile update error:", error);
    res.status(500).json({ error: serverError(error) });
  }
});

// ——— API ———

app.get("/api/health", (_req, res) => {
  const connected = mongoose.connection.readyState === 1;
  const payload = config.isDev
    ? {
        connected,
        database: mongoose.connection.name || null,
        collection: COLLECTION_NAME,
        host: mongoose.connection.host || null,
      }
    : { connected };

  if (config.isProd && !connected) {
    return res.status(503).json(payload);
  }
  res.json(payload);
});

app.post("/api/igdb/search", requireAuth, async (req, res) => {
  try {
    const { query } = req.body;
    if (typeof query !== "string" || !query.trim()) {
      return res.status(400).json({ error: "Search query is required" });
    }

    const token = await getIGDBToken();
    const clientId = config.igdbClientId;
    const safeQuery = escapeIgdbSearch(query.trim());

    const response = await axios.post(
      "https://api.igdb.com/v4/games",
      `search "${safeQuery}"; fields name, cover.url, first_release_date; limit 10;`,
      {
        headers: {
          "Client-ID": clientId,
          "Authorization": `Bearer ${token}`,
        },
      }
    );

    const games = response.data.map((g: any) => ({
      igdbId: g.id,
      title: g.name,
      coverUrl: g.cover?.url ? toCoverUrl(`https:${g.cover.url}`) : null,
      releaseYear: g.first_release_date ? new Date(g.first_release_date * 1000).getFullYear() : null,
    }));

    res.json(games);
  } catch (error: unknown) {
    console.error("IGDB Search Error:", error);
    res.status(500).json({ error: serverError(error) });
  }
});

app.get("/api/games/stats", requireAuth, async (req: AuthRequest, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: "Database not connected" });
    }

    const userId = new mongoose.Types.ObjectId(req.userId);
    const match = { userId };

    const ratedMatch = { ...match, rating: { $ne: null, $gte: 0, $lte: 10 } };

    const [totalGames, statusAgg, ratingAgg, topRated, bottomRated, withNotesCount] = await Promise.all([
      Game.countDocuments(match),
      Game.aggregate([
        { $match: match },
        {
          $addFields: {
            normalizedStatus: {
              $cond: [{ $in: ["$status", [...GAME_STATUSES]] }, "$status", "playing"],
            },
          },
        },
        { $group: { _id: "$normalizedStatus", count: { $sum: 1 } } },
      ]),
      Game.aggregate([
        { $match: ratedMatch },
        { $group: { _id: null, averageRating: { $avg: "$rating" }, count: { $sum: 1 } } },
      ]),
      Game.findOne(ratedMatch).sort({ rating: -1, title: 1 }).select("title rating").lean(),
      Game.findOne(ratedMatch).sort({ rating: 1, title: 1 }).select("title rating").lean(),
      Game.countDocuments({ ...match, notes: { $regex: /\S/ } }),
    ]);

    const byStatus: Record<GameStatus, number> = {
      playing: 0,
      complete: 0,
      backlog: 0,
      dropped: 0,
    };
    for (const row of statusAgg) {
      const status = row._id;
      if (isValidGameStatus(status)) {
        byStatus[status] = row.count as number;
      }
    }

    const ratedCount = ratingAgg[0]?.count ?? 0;
    const averageRating =
      ratedCount > 0 ? Math.round((ratingAgg[0].averageRating as number) * 10) / 10 : null;

    res.json({
      totalGames,
      byStatus,
      ratedCount,
      unratedCount: totalGames - ratedCount,
      averageRating,
      topRated: topRated
        ? { title: topRated.title as string, rating: topRated.rating as number }
        : null,
      bottomRated: bottomRated
        ? { title: bottomRated.title as string, rating: bottomRated.rating as number }
        : null,
      withNotesCount,
    });
  } catch (error: unknown) {
    console.error("GET /api/games/stats error:", error);
    res.status(500).json({ error: serverError(error) });
  }
});

app.get("/api/games", requireAuth, async (req: AuthRequest, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        error: "Database not connected. Please ensure MONGODB_URI is set correctly in environment variables.",
      });
    }

    const { page = 1, limit = 10, search = "", sort = "addedAt", order = "desc", status } = req.query;

    const query: any = { userId: req.userId };
    if (search) {
      query.title = { $regex: search, $options: "i" };
    }
    if (status && status !== "all" && isValidGameStatus(status)) {
      if (status === "backlog") {
        query.$or = [{ status: "backlog" }, { status: { $exists: false } }];
      } else {
        query.status = status;
      }
    }

    const sortObj: any = {};
    sortObj[sort as string] = order === "desc" ? -1 : 1;

    const skip = (Number(page) - 1) * Number(limit);

    const docs = await Game.find(query).sort(sortObj).skip(skip).limit(Number(limit)).lean();

    const total = await Game.countDocuments(query);

    res.json({
      games: docs.map((doc) => normalizeGame(doc as Record<string, unknown>)),
      total,
      pages: Math.ceil(total / Number(limit)),
      currentPage: Number(page),
    });
  } catch (error: unknown) {
    console.error("API Error (/api/games):", error);
    res.status(500).json({
      error: serverError(error),
      stack: config.isDev && error instanceof Error ? error.stack : undefined,
    });
  }
});

app.post("/api/games", requireAuth, async (req: AuthRequest, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: "Database not connected" });
    }

    const { igdbId, title, coverUrl, releaseYear, status } = req.body;

    if (!igdbId || !title) {
      return res.status(400).json({ error: "igdbId and title are required" });
    }

    if (!isValidGameStatus(status)) {
      return res.status(400).json({
        error: "Status is required and must be playing, complete, backlog, or dropped",
      });
    }

    const existing = await Game.findOne({ userId: req.userId, igdbId });
    if (existing) {
      return res.status(409).json({ error: "This game is already in your collection" });
    }

    const game = new Game({
      userId: req.userId,
      igdbId,
      title,
      coverUrl,
      releaseYear,
      status,
    });
    await game.save();
    res.status(201).json(normalizeGame(game.toObject() as Record<string, unknown>));
  } catch (error: unknown) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) {
      return res.status(409).json({ error: "This game is already in your collection" });
    }
    console.error("POST /api/games error:", error);
    res.status(500).json({ error: serverError(error) });
  }
});

app.patch("/api/games/:id", requireAuth, async (req: AuthRequest, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: "Database not connected" });
    }
    const { rating, notes, status } = req.body;
    const updates: { rating?: number | null; notes?: string; status?: GameStatus } = {};

    if (rating !== undefined) {
      if (rating === null) {
        updates.rating = null;
      } else if (typeof rating === "number" && rating >= 0 && rating <= 10) {
        updates.rating = rating;
      } else {
        return res.status(400).json({ error: "Rating must be 0–10 or null (not rated)" });
      }
    }
    if (notes !== undefined) {
      if (typeof notes !== "string" || notes.length > NOTES_MAX_LENGTH) {
        return res.status(400).json({ error: `Notes cannot exceed ${NOTES_MAX_LENGTH} characters` });
      }
      updates.notes = notes;
    }
    if (status !== undefined) {
      if (!isValidGameStatus(status)) {
        return res.status(400).json({ error: "Status must be playing, complete, backlog, or dropped" });
      }
      updates.status = status;
    }

    const game = await Game.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    );

    if (!game) {
      return res.status(404).json({ error: "Game not found" });
    }

    res.json(normalizeGame(game.toObject() as Record<string, unknown>));
  } catch (error: unknown) {
    console.error("PATCH /api/games error:", error);
    res.status(500).json({ error: serverError(error) });
  }
});

app.delete("/api/games/:id", requireAuth, async (req: AuthRequest, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: "Database not connected" });
    }
    const result = await Game.findOneAndDelete({ _id: req.params.id, userId: req.userId });
    if (!result) {
      return res.status(404).json({ error: "Game not found" });
    }
    res.json({ message: "Game removed" });
  } catch (error: unknown) {
    console.error("DELETE /api/games error:", error);
    res.status(500).json({ error: serverError(error) });
  }
});

async function startServer() {
  validateConfig();
  console.log(`Starting in ${config.nodeEnv} mode`);

  await connectDatabase();
  await ensureGameIndexes();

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
