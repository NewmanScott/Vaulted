import type { NextFunction, Request, Response } from "express";
import { isIPv6 } from "node:net";
import jwt from "jsonwebtoken";
import { config } from "../config/env.ts";
import { User } from "./auth/userModel.ts";
import { isDatabaseConnected } from "./database.ts";

export interface AuthRequest extends Request {
  userId?: string;
}

/** What a session token holds. No version counts as 0: the password has never changed. */
interface SessionToken {
  userId: string;
  sessionVersion?: number;
}

export function signSession(user: { _id: unknown; sessionVersion?: number | null }): string {
  const payload: SessionToken = { userId: String(user._id), sessionVersion: user.sessionVersion ?? 0 };
  return jwt.sign(payload, config.jwtSecret, { expiresIn: "7d" });
}

/** The user-facing message for an unexpected error. Shows the real message only in dev. */
export function serverError(error: unknown): string {
  if (config.isDev && error instanceof Error) {
    return error.message;
  }
  return "Something went wrong. Please try again.";
}

export const SESSION_ENDED = "Invalid or expired session. Please log in again.";

/** Lets a request through while its session lasts: the token is valid, the account still exists, and its password hasn't changed since. */
export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: "Login required" });
  }
  const sessionEnded = () => res.status(401).json({ error: SESSION_ENDED });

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
    if (!user || (user.sessionVersion ?? 0) !== (payload.sessionVersion ?? 0)) return sessionEnded();
  } catch (error: unknown) {
    console.error("Session check error:", error);
    return res.status(500).json({ error: serverError(error) });
  }
  req.userId = payload.userId;
  next();
}

/**
 * The address a request came from, for limits. On Render every request passes through Cloudflare, which sets
 * CF-Connecting-IP itself; X-Forwarded-For can start with whatever the visitor sent. Elsewhere neither can be believed.
 */
export function visitorAddress(req: Request): string {
  const forwarded = process.env.RENDER === "true" ? req.headers["cf-connecting-ip"] : undefined;
  const address = (typeof forwarded === "string" && forwarded) || req.socket.remoteAddress || "";
  const unmapped = address.replace(/^::ffff:(?=\d+\.)/i, "");
  if (!isIPv6(unmapped)) return unmapped;

  // One visitor usually has a whole /64 network, so its four groups stand for them.
  const [head, tail] = unmapped.split("::").map((part) => (part ? part.split(":") : []));
  const zeros = tail ? Array<string>(Math.max(0, 8 - head.length - tail.length)).fill("0") : [];
  return [...head, ...zeros, ...(tail ?? [])].slice(0, 4).join(":");
}

/** Answers 503 while MongoDB is not connected, so handlers never check the connection. */
export function requireDatabase(_req: Request, res: Response, next: NextFunction) {
  if (!isDatabaseConnected()) {
    return res.status(503).json({ error: "Database not connected" });
  }
  next();
}
