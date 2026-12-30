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

function send(method: string, path: string, { body, token, headers }: { body?: unknown; token?: string; headers?: Record<string, string> } = {}) {
  return fetch(`http://localhost:${(server.address() as AddressInfo).port}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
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
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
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

/** Log in or sign up as a visitor Render forwards, who may send headers of their own. */
const from = (address: string, path: "login" | "register", username: string, password: string, headers = {}) =>
  send("POST", `/api/auth/${path}`, {
    body: { username, password },
    headers: { ...headers, "CF-Connecting-IP": address },
  });

async function expectLimited(response: Response, seconds: number) {
  expect(response.status).toBe(429);
  expect(response.headers.get("Retry-After")).toBe(String(seconds));
  expect(await response.json()).toEqual({ error: `Too many attempts. Wait ${seconds / 60} minutes and try again.` });
}

it("limits failed logins by address, whatever forwarding header is sent, and lets it in again afterwards", async () => {
  vi.stubEnv("RENDER", "true");
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() });

  // Logins that work don't count, and don't clear the failed ones either.
  for (let n = 0; n < 10; n++) {
    expect((await from("203.0.113.1", "login", "ada", OLD)).status).toBe(200);
    expect((await from("203.0.113.1", "login", `nobody_${n}`, "not-it")).status).toBe(401);
  }

  await expectLimited(await from("203.0.113.1", "login", "ada", OLD, { "X-Forwarded-For": "198.51.100.7" }), 900);
  expect((await from("203.0.113.2", "login", "ada", OLD)).status).toBe(200);

  vi.setSystemTime(Date.now() + 15 * 60 * 1000);
  expect((await from("203.0.113.1", "login", "ada", OLD)).status).toBe(200);
});

it("leaves each address one try at a username guessed too often, so the player is never locked out", async () => {
  await register("grace");
  vi.stubEnv("RENDER", "true");
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() });

  const guesses = await Promise.all(
    Array.from({ length: 50 }, (_, n) => from(`198.51.100.${n % 10}`, "login", n % 2 ? "grace" : "GRACE", "not-it"))
  );
  expect(guesses.every(({ status }) => status === 401)).toBe(true);

  // The right password always works at the first try, and as often as the player likes.
  expect((await from("203.0.113.20", "login", "grace", OLD)).status).toBe(200);
  expect((await from("203.0.113.20", "login", "grace", OLD)).status).toBe(200);

  expect((await from("203.0.113.21", "login", "grace", "not-it")).status).toBe(401);
  // Trying again before the wait is over doesn't use up the address's own limit.
  for (let n = 0; n < 12; n++) {
    await expectLimited(await from("203.0.113.21", "login", "grace", OLD), 900);
  }
  expect((await from("203.0.113.21", "login", "ada", OLD)).status).toBe(200);

  vi.setSystemTime(Date.now() + 15 * 60 * 1000);
  expect((await from("203.0.113.21", "login", "grace", OLD)).status).toBe(200);
});

it("doesn't count a login or sign-up the server failed to handle", async () => {
  vi.stubEnv("RENDER", "true");
  vi.spyOn(console, "error").mockImplementation(() => {});
  const findOne = vi.spyOn(User, "findOne").mockRejectedValue(new Error("database fault"));
  for (let n = 0; n < 10; n++) {
    expect((await from("203.0.113.40", "login", "ada", OLD)).status).toBe(500);
  }
  findOne.mockRestore();
  expect((await from("203.0.113.40", "login", "ada", OLD)).status).toBe(200);

  const create = vi.spyOn(User, "create").mockRejectedValue(new Error("database fault"));
  for (let n = 0; n < 10; n++) {
    expect((await from("203.0.113.40", "register", "lin", OLD)).status).toBe(500);
  }
  create.mockRestore();
  expect((await from("203.0.113.40", "register", "lin", OLD)).status).toBe(201);
}, 30_000);

it("limits new accounts by address, and allows more afterwards", async () => {
  vi.stubEnv("RENDER", "true");
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() });
  const signUp = (address: string, username: string) => from(address, "register", username, OLD);

  for (let n = 0; n < 10; n++) {
    expect((await signUp("203.0.113.30", `new_${n}`)).status).toBe(201);
    // Not a new account, so not counted.
    expect((await signUp("203.0.113.30", "ada")).status).toBe(409);
  }
  await expectLimited(await signUp("203.0.113.30", "one_more"), 3600);
  expect((await signUp("203.0.113.31", "one_more")).status).toBe(201);

  vi.setSystemTime(Date.now() + 60 * 60 * 1000);
  expect((await signUp("203.0.113.30", "later")).status).toBe(201);
}, 30_000);
