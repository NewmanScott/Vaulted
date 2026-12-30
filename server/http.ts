import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config/env.ts";
import { User } from "./auth/userModel.ts";
import { isDatabaseConnected } from "./database.ts";

export interface AuthRequest extends Request {
  userId?: string;
}

/** What a session token holds. Tokens from before sessions could be ended have no version, which counts as 0. */
interface SessionToken {
  userId: string;
  sessionVersion?: number;
}

export function signSession(user: { _id: unknown; sessionVersion: number }): string {
  const payload: SessionToken = { userId: String(user._id), sessionVersion: user.sessionVersion };
  return jwt.sign(payload, config.jwtSecret, { expiresIn: "7d" });
}

/** The user-facing message for an unexpected error. Shows the real message only in dev. */
export function serverError(error: unknown): string {
  if (config.isDev && error instanceof Error) {
    return error.message;
  }
  return "Something went wrong. Please try again.";
}

/** Lets a request through while its session lasts: the token is valid, and the password hasn't changed since. */
export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: "Login required" });
  }
  const sessionEnded = () =>
    res.status(401).json({ error: "Invalid or expired session. Please log in again." });

  let payload: SessionToken;
  try {
    payload = jwt.verify(token, config.jwtSecret) as SessionToken;
  } catch {
    return sessionEnded();
  }
  if (!isDatabaseConnected()) {
    return res.status(503).json({ error: "Database not connected" });
  }
  try {
    const user = await User.findById(payload.userId).select("sessionVersion");
    if (!user || user.sessionVersion !== (payload.sessionVersion ?? 0)) return sessionEnded();
  } catch (error: unknown) {
    console.error("Session check error:", error);
    return res.status(500).json({ error: serverError(error) });
  }
  req.userId = payload.userId;
  next();
}

/** Answers 503 while MongoDB is not connected, so handlers never check the connection. */
export function requireDatabase(_req: Request, res: Response, next: NextFunction) {
  if (!isDatabaseConnected()) {
    return res.status(503).json({ error: "Database not connected" });
  }
  next();
}
