import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { config } from "../../config/env.ts";
import type { AuthSession } from "../../src/types.ts";
import { createApp } from "../app.ts";
import { createFakeCatalog } from "../catalog/fakeCatalog.ts";
import { signSession } from "../http.ts";
import { useTestDatabase } from "../testDatabase.ts";
import { User } from "./userModel.ts";

useTestDatabase();

let server: Server;
beforeAll(async () => {
  const app = createApp({ catalog: createFakeCatalog([]) });
  await new Promise<void>((resolve) => (server = app.listen(0, resolve)));
});
afterAll(() => {
  server.close();
});

function send(method: string, path: string, { body, token }: { body?: unknown; token?: string } = {}) {
  return fetch(`http://localhost:${(server.address() as AddressInfo).port}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const OLD = "old-password";
const NEW = "new-password";

const login = (password: string) => send("POST", "/api/auth/login", { body: { username: "ada", password } });
const meStatus = async (token: string) => (await send("GET", "/api/auth/me", { token })).status;
const changePassword = (token: string, currentPassword: unknown, newPassword: unknown) =>
  send("POST", "/api/auth/password", { token, body: { currentPassword, newPassword } });

/** Saved directly: registering hashes the password slowly on purpose. */
async function register(username: string) {
  const user = await User.create({ username, passwordHash: await bcrypt.hash(OLD, 4) });
  return { id: String(user._id), token: signSession(user) };
}

let session: { id: string; token: string };
beforeEach(async () => {
  session = await register("ada");
});
afterEach(() => {
  vi.useRealTimers();
});

it("changes the password, so only the new one logs in", async () => {
  expect((await changePassword(session.token, OLD, NEW)).status).toBe(200);

  expect((await login(OLD)).status).toBe(401);
  expect((await login(NEW)).status).toBe(200);
});

it("signs out every other session, on every route, and keeps the one that made the change", async () => {
  const other: AuthSession = await (await login(OLD)).json();

  const { token } = await (await changePassword(session.token, OLD, NEW)).json();

  for (const ended of [other.token, session.token]) {
    expect(await meStatus(ended)).toBe(401);
    expect((await send("GET", "/api/games", { token: ended })).status).toBe(401);
    expect((await send("POST", "/api/igdb/lookup", { token: ended, body: { igdbIds: [] } })).status).toBe(401);
  }
  expect(await meStatus(token)).toBe(200);
});

it("accepts a token from before sessions could be ended, until the password changes", async () => {
  const oldToken = jwt.sign({ userId: session.id }, config.jwtSecret);
  expect(await meStatus(oldToken)).toBe(200);

  await changePassword(session.token, OLD, NEW);
  expect(await meStatus(oldToken)).toBe(401);
});

it("refuses a wrong current password and changes nothing", async () => {
  const response = await changePassword(session.token, "not-it", NEW);

  // Not 401, which tells the browser its session is over.
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: "Your current password is wrong" });
  expect(await meStatus(session.token)).toBe(200);
  expect((await login(OLD)).status).toBe(200);
});

it.each([
  ["no current password", undefined, NEW, "Enter your current password and a new one"],
  ["no new password", OLD, "", "Enter your current password and a new one"],
  ["a current password that isn't text", { $ne: "" }, NEW, "Enter your current password and a new one"],
  ["a new password that is too short to register with", OLD, "12345", "Password must be at least 6 characters"],
])("refuses %s", async (_, currentPassword, newPassword, error) => {
  const response = await changePassword(session.token, currentPassword, newPassword);

  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error });
  expect((await login(OLD)).status).toBe(200);
});

it("needs a session", async () => {
  expect((await changePassword("", OLD, NEW)).status).toBe(401);
});

it("lets only one of two changes made at once through", async () => {
  const responses = await Promise.all([
    changePassword(session.token, OLD, "first-new-one"),
    changePassword(session.token, OLD, "second-new-one"),
  ]);

  expect(responses.filter(({ status }) => status === 200)).toHaveLength(1);
});

it("limits attempts for each account, and lets the player in again afterwards", async () => {
  const other = await register("grace");
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() });

  const guesses = await Promise.all(Array.from({ length: 6 }, () => changePassword(session.token, "not-it", NEW)));
  expect(guesses.filter(({ status }) => status === 400)).toHaveLength(5);
  expect(guesses.filter(({ status }) => status === 429)).toHaveLength(1);

  const limited = await changePassword(session.token, OLD, NEW);
  expect(limited.status).toBe(429);
  expect(limited.headers.get("Retry-After")).toBe("900");
  expect(await limited.json()).toEqual({ error: "Too many attempts. Wait 15 minutes and try again." });
  expect((await changePassword(other.token, OLD, NEW)).status).toBe(200);

  vi.setSystemTime(Date.now() + 15 * 60 * 1000);
  expect((await changePassword(session.token, OLD, NEW)).status).toBe(200);
});
