import bcrypt from "bcryptjs";
import { Router, type Request, type Response } from "express";
import { config } from "../../config/env.ts";
import {
  AUTH_ERRORS,
  normalizeUsername,
  validateLoginInput,
  validatePasswordChange,
  validateRegisterInput,
} from "../../src/lib/authValidation.ts";
import { collectionFor } from "../collection/collection.ts";
import { requireAuth, requireDatabase, serverError, signSession, visitorAddress, type AuthRequest } from "../http.ts";
import { createAttemptLimit } from "./attemptLimit.ts";
import { serializeUser, User } from "./userModel.ts";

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

function tooManyAttempts(res: Response, wait: number) {
  const minutes = Math.ceil(wait / 60);
  return res
    .status(429)
    .set("Retry-After", String(wait))
    .json({ error: `Too many attempts. Wait ${minutes} minute${minutes === 1 ? "" : "s"} and try again.` });
}

/** In development, this machine isn't limited by address: the end-to-end suite registers an account for each test. */
function addressToLimit(req: Request): string | null {
  const address = visitorAddress(req);
  // The second is ::1, as visitorAddress shortens it.
  const isThisMachine = address === "127.0.0.1" || address === "0:0:0:0";
  return config.isDev && isThisMachine ? null : address;
}

export function authRoutes(): Router {
  const router = Router();
  const passwordAttempts = createAttemptLimit({ max: 5, windowMs: 15 * 60 * 1000 });
  const failedLoginsByAddress = createAttemptLimit({ max: 10, windowMs: 15 * 60 * 1000 });
  // Far above the address limit, so one address can't use up a player's username.
  const failedLoginsByUsername = createAttemptLimit({ max: 50, windowMs: 15 * 60 * 1000 });
  // Past the username's limit each address still gets one try, so guessing from elsewhere never locks the player out.
  const lastTries = createAttemptLimit({ max: 1, windowMs: 15 * 60 * 1000 });
  const newAccountsByAddress = createAttemptLimit({ max: 10, windowMs: 60 * 60 * 1000 });

  router.post("/register", requireDatabase, async (req, res) => {
    try {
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

      const address = addressToLimit(req);
      const wait = address === null ? 0 : newAccountsByAddress.attempt(address);
      if (wait > 0) return tooManyAttempts(res, wait);

      let user;
      try {
        const passwordHash = await bcrypt.hash(password, 12);
        user = await User.create({ username: normalized, passwordHash });
      } catch (error: unknown) {
        if (address !== null) newAccountsByAddress.refund(address);
        throw error;
      }
      res.status(201).json({ token: signSession(user), user: serializeUser(user) });
    } catch (error: unknown) {
      console.error("Register error:", error);
      res.status(500).json({ error: serverError(error) });
    }
  });

  router.post("/login", requireDatabase, async (req, res) => {
    // Takes back what this login counted, unless it turns out to be a wrong username or password.
    const refunds: (() => void)[] = [];
    const refund = () => refunds.forEach((takeBack) => takeBack());
    try {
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
      const address = addressToLimit(req);
      // Counted before the password is checked, so guesses sent all at once can't slip through.
      const count = (limit: ReturnType<typeof createAttemptLimit>, key: string) => {
        const wait = limit.attempt(key);
        if (wait === 0) refunds.push(() => limit.refund(key));
        return wait;
      };
      const addressWait = address === null ? 0 : count(failedLoginsByAddress, address);
      if (addressWait > 0) return tooManyAttempts(res, addressWait);
      if (count(failedLoginsByUsername, normalized) > 0) {
        const wait = count(lastTries, `${normalized} ${visitorAddress(req)}`);
        if (wait > 0) {
          refund();
          return tooManyAttempts(res, wait);
        }
      }

      const user = await User.findOne({ username: normalized });
      if (!user) {
        return res.status(401).json({ error: AUTH_ERRORS.loginInvalid });
      }

      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) {
        return res.status(401).json({ error: AUTH_ERRORS.loginInvalid });
      }

      refund();
      res.json({ token: signSession(user), user: serializeUser(user) });
    } catch (error: unknown) {
      refund();
      console.error("Login error:", error);
      res.status(500).json({ error: serverError(error) });
    }
  });

  router.get("/me", requireAuth, requireDatabase, getAuthenticatedUser);

  router.post("/password", requireAuth, requireDatabase, async (req: AuthRequest, res) => {
    try {
      const { currentPassword, newPassword } = req.body;
      const validationError = validatePasswordChange(
        typeof currentPassword === "string" ? currentPassword : "",
        typeof newPassword === "string" ? newPassword : ""
      );
      if (validationError) {
        return res.status(400).json({ error: validationError });
      }

      const wait = passwordAttempts.attempt(req.userId!);
      if (wait > 0) return tooManyAttempts(res, wait);

      const user = await User.findById(req.userId);
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }
      // Not 401, which tells the browser its session is over.
      if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
        return res.status(400).json({ error: AUTH_ERRORS.currentPasswordWrong });
      }

      const passwordHash = await bcrypt.hash(newPassword, 12);
      // Matching the old hash too: another change may have gone through since it was checked.
      const changed = await User.findOneAndUpdate(
        { _id: user._id, passwordHash: user.passwordHash },
        { $set: { passwordHash }, $inc: { sessionVersion: 1 } },
        { returnDocument: "after" }
      );
      if (!changed) {
        return res.status(400).json({ error: AUTH_ERRORS.currentPasswordWrong });
      }

      passwordAttempts.reset(req.userId!);
      res.json({ token: signSession(changed) });
    } catch (error: unknown) {
      console.error("Password change error:", error);
      res.status(500).json({ error: serverError(error) });
    }
  });

  // A POST because some proxies drop the body of a DELETE.
  router.post("/delete", requireAuth, requireDatabase, async (req: AuthRequest, res) => {
    try {
      const { password } = req.body;
      if (typeof password !== "string" || !password) {
        return res.status(400).json({ error: AUTH_ERRORS.currentPasswordRequired });
      }

      const wait = passwordAttempts.attempt(req.userId!);
      if (wait > 0) return tooManyAttempts(res, wait);

      const user = await User.findById(req.userId);
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }
      // Not 401, which tells the browser its session is over.
      if (!(await bcrypt.compare(password, user.passwordHash))) {
        return res.status(400).json({ error: AUTH_ERRORS.currentPasswordWrong });
      }
      passwordAttempts.reset(req.userId!);

      // The Games first: if anything fails, the account is still there to try again with.
      const collection = collectionFor(req.userId!);
      await collection.clear();
      await User.deleteOne({ _id: user._id });
      // Again, for a Game added in between. The account is gone, so a failure here must not read as one to try again.
      await collection.clear().catch((error: unknown) => {
        console.error(`Games may remain of deleted account ${req.userId}:`, error);
      });
      res.json({ message: "Account deleted" });
    } catch (error: unknown) {
      console.error("Account deletion error:", error);
      res.status(500).json({ error: "Your account wasn't deleted, but some of its Games may be gone. Try again." });
    }
  });

  router.patch("/profile", requireAuth, requireDatabase, async (req: AuthRequest, res) => {
    try {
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

  return router;
}
