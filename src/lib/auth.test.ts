import { afterEach, expect, it, vi } from "vitest";
import { blockedStorage, fakeStorage } from "./fakeStorage.ts";

afterEach(() => vi.unstubAllGlobals());

/** The token helpers as a freshly loaded page has them. */
const loadPage = () => {
  vi.resetModules();
  return import("./auth.ts");
};

it("keeps the token across a reload until it is cleared", async () => {
  vi.stubGlobal("localStorage", fakeStorage());
  (await loadPage()).setToken("abc");

  const { getToken, clearToken } = await loadPage();
  expect(getToken()).toBe("abc");
  clearToken();
  expect(getToken()).toBeNull();
  expect((await loadPage()).getToken()).toBeNull();
});

it("keeps the token until the page reloads when storage is blocked", async () => {
  vi.stubGlobal("localStorage", blockedStorage());
  const { getToken, setToken, clearToken } = await loadPage();

  expect(getToken()).toBeNull();
  setToken("abc");
  expect(getToken()).toBe("abc");
  expect((await loadPage()).getToken()).toBeNull();

  clearToken();
  expect(getToken()).toBeNull();
});

it("uses the new token, not the stored one, when storage can be read but not written", async () => {
  const storage = fakeStorage({ vaulted_token: "old" });
  storage.setItem = () => {
    throw new Error("QuotaExceededError");
  };
  vi.stubGlobal("localStorage", storage);
  const { getToken, setToken, clearToken } = await loadPage();

  setToken("new");
  expect(getToken()).toBe("new");
  clearToken();
  expect(getToken()).toBeNull();
});
