import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config/env.ts";
import { isDatabaseConnected } from "./database.ts";

export interface AuthRequest extends Request {
  userId?: string;
}

/** The user-facing message for an unexpected error. Shows the real message only in dev. */
export function serverError(error: unknown): string {
  if (config.isDev && error instanceof Error) {
    return error.message;
  }
  return "Something went wrong. Please try again.";
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: "Login required" });
  }
  try {
    const payload = jwt.verify(token, config.jwtSecret) as { userId: string };
    req.userId = payload.userId;
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired session. Please log in again." });
  }
}

/** Answers 503 while MongoDB is not connected, so handlers never check the connection. */
export function requireDatabase(_req: Request, res: Response, next: NextFunction) {
  if (!isDatabaseConnected()) {
    return res.status(503).json({ error: "Database not connected" });
  }
  next();
}
