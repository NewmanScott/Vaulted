import { expect, type Page } from "@playwright/test";
import type { CollectionStats, GameStatus } from "../src/types";

export const TEST_PASSWORD = "testpass123";

export function uniqueUsername(prefix = "u"): string {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const username = `${prefix}_${id}`.replace(/[^a-z0-9_]/g, "").slice(0, 24);
  return username.length >= 3 ? username : `u_${id}`.slice(0, 24);
}

export async function openAuthModal(page: Page) {
  await page.getByRole("button", { name: "Login", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your Account" })).toBeVisible();
}

export async function registerAccount(page: Page, username: string, password = TEST_PASSWORD) {
  await openAuthModal(page);
  await page.getByRole("button", { name: "Create Account" }).first().click();
  await page.locator('input[autocomplete="username"]').fill(username);
  await page.locator('input[autocomplete="new-password"]').fill(password);
  await page.locator("form").getByRole("button", { name: "Create Account" }).click();
  await expect(page.getByRole("heading", { name: "Your Account" })).toBeHidden({ timeout: 10_000 });
  await expect(page.getByRole("button", { name: "Add Game", exact: true })).toBeVisible();
}

export async function loginAccount(page: Page, username: string, password = TEST_PASSWORD) {
  await openAuthModal(page);
  // The dialog reopens on Create Account when that was used last.
  await page.getByRole("dialog").getByRole("button", { name: "Login" }).first().click();
  await page.locator('input[autocomplete="username"]').fill(username);
  await page.locator('input[autocomplete="current-password"]').fill(password);
  await page.locator("form").getByRole("button", { name: "Login" }).click();
  await expect(page.getByRole("heading", { name: "Your Account" })).toBeHidden({ timeout: 10_000 });
  await expect(page.getByRole("button", { name: "Add Game", exact: true })).toBeVisible();
}

export async function openUserMenu(page: Page, username: string) {
  await page.getByRole("button", { name: username }).click();
  await expect(page.getByRole("menuitem", { name: "Logout" })).toBeVisible();
}

export async function openAddGameModal(page: Page) {
  await page.getByRole("button", { name: "Add Game", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Add Game" })).toBeVisible();
}

export async function retrieveGameFromSearch(page: Page, query: string, title: string) {
  await page.getByRole("searchbox", { name: "Search for a game to add" }).fill(query);
  await expect(page.getByText(title, { exact: true })).toBeVisible({ timeout: 10_000 });

  const retrieve = page.getByRole("button", { name: `Add ${title} to collection` });
  const [response] = await Promise.all([
    page.waitForResponse(
      (res) => res.url().includes("/api/games") && res.request().method() === "POST"
    ),
    retrieve.click(),
  ]);

  expect(response.ok(), await response.text()).toBeTruthy();

  await expectAddedInPalette(page, title);
  await finishAddingGames(page);
  await expect(page.getByRole("heading", { name: title, level: 3 })).toBeVisible({ timeout: 15_000 });
}

/** The palette stays open after an Add, marking that row Added. */
export async function expectAddedInPalette(page: Page, title: string) {
  await expect(page.getByRole("button", { name: `${title} added to collection` })).toHaveText("Added ✓");
  await expect(page.getByRole("heading", { name: "Add Game" })).toBeVisible();
}

/** Closes Add Game with its Done button. */
export async function finishAddingGames(page: Page) {
  await page.getByRole("dialog").getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Add Game" })).toBeHidden({ timeout: 15_000 });
}

/** One search result's row in the Add Game palette. */
export function searchResultRow(page: Page, title: string) {
  return page
    .getByRole("dialog")
    .locator("div.grid")
    .filter({ has: page.getByRole("heading", { name: title, exact: true, level: 3 }) });
}

export function statusTab(page: Page, label: string) {
  return page
    .locator("div")
    .filter({ has: page.getByRole("button", { name: "All Games" }) })
    .getByRole("button", { name: label, exact: true });
}

/** The Status buttons under one search result in the Add Game modal. */
export function searchResultStatus(page: Page, title: string, status: GameStatus) {
  return page
    .getByRole("group", { name: `Status for ${title}` })
    .getByRole("button", { name: STATUS_LABELS[status], exact: true });
}

const STATUS_LABELS: Record<GameStatus, string> = {
  playing: "Playing",
  complete: "Complete",
  backlog: "Backlog",
  dropped: "Dropped",
};

export function statsModal(page: Page) {
  return page
    .locator("div.fixed.inset-0")
    .filter({ has: page.getByRole("heading", { name: "Stats", exact: true }) });
}

export async function openStatsModal(page: Page, _username?: string): Promise<CollectionStats> {
  const [response] = await Promise.all([
    page.waitForResponse(
      (res) => res.url().includes("/api/games/stats") && res.request().method() === "GET"
    ),
    page.getByRole("banner").getByRole("button", { name: "Stats", exact: true }).click(),
  ]);

  expect(response.ok(), await response.text()).toBeTruthy();
  await expect(page.getByRole("heading", { name: "Stats", exact: true })).toBeVisible();
  await expect(page.getByText("Loading stats")).toBeHidden({ timeout: 10_000 });

  return response.json() as Promise<CollectionStats>;
}

function statTerm(page: Page, label: string) {
  return statsModal(page)
    .locator("dt")
    .filter({ hasText: new RegExp(`^${label}$`) });
}

export function statCardValue(page: Page, label: string) {
  return statTerm(page, label).locator("xpath=following-sibling::dd[1]");
}

export function statusBreakdownCount(page: Page, label: string) {
  return statTerm(page, label).locator("xpath=following-sibling::dd[1]").locator("span");
}

export async function addGameWithStatus(page: Page, title: string, status: GameStatus) {
  await openAddGameModal(page);
  await page.getByRole("searchbox", { name: "Search for a game to add" }).fill(title);
  await expect(page.getByText(title, { exact: true })).toBeVisible({ timeout: 10_000 });

  if (status !== "playing") {
    await searchResultStatus(page, title, status).click();
  }

  const retrieve = page.getByRole("button", { name: `Add ${title} to collection` });
  const [response] = await Promise.all([
    page.waitForResponse(
      (res) => res.url().includes("/api/games") && res.request().method() === "POST"
    ),
    retrieve.click(),
  ]);

  expect(response.ok(), await response.text()).toBeTruthy();
  await expectAddedInPalette(page, title);
  await finishAddingGames(page);
}

/** Adds `count` Games straight through the API, titled "Game 01", "Game 02", … */
export async function seedGames(page: Page, count: number) {
  const token = await page.evaluate(() => localStorage.getItem("vaulted_token"));
  for (let n = 1; n <= count; n++) {
    const title = `Game ${String(n).padStart(2, "0")}`;
    const response = await page.request.post("/api/games", {
      headers: { Authorization: `Bearer ${token}` },
      data: { igdbId: 900_000 + n, title, coverUrl: null, releaseYear: null, status: "playing" },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
  }
}

/** The WCAG contrast ratio of two `rgb()` colors. */
export function contrast(a: string, b: string): number {
  const luminance = (color: string) => {
    const [red, green, blue] = color.match(/[\d.]+/g)!.map((n) => {
      const c = Number(n) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

/** Waits for a change to a Game to reach the server and be answered. */
export function waitForPatch(page: Page) {
  return page.waitForResponse((res) => /\/api\/games\/[^/]+$/.test(res.url()) && res.request().method() === "PATCH");
}

/** Shows the Collection as a list, whose rows have an Edit button. On a phone the switch is in the View menu instead. */
export async function showList(page: Page) {
  await page.getByRole("group", { name: "Layout" }).getByRole("button", { name: "List" }).click();
}

export async function editGame(
  page: Page,
  title: string,
  updates: { rating?: number | null; status?: GameStatus; notes?: string }
) {
  await page.getByLabel("Filter by status").getByRole("button", { name: "All Games" }).click();
  await showList(page);
  await page.getByRole("button", { name: `Edit ${title}` }).click();

  const editModal = page.getByRole("dialog").filter({
    has: page.getByRole("heading", { name: title, exact: true, level: 2 }),
  });
  await expect(editModal.getByRole("button", { name: "Save Changes" })).toBeVisible();

  if (updates.rating !== undefined) {
    const ratingButton = updates.rating === null ? "Not rated" : `Rating ${updates.rating} of 10`;
    await editModal.getByRole("radio", { name: ratingButton, exact: true }).click();
  }

  if (updates.status) {
    await editModal.getByRole("button", { name: STATUS_LABELS[updates.status], exact: true }).click();
  }

  if (updates.notes !== undefined) {
    await editModal.locator("textarea").fill(updates.notes);
  }

  const [response] = await Promise.all([
    waitForPatch(page),
    editModal.getByRole("button", { name: "Save Changes" }).click(),
  ]);

  expect(response.ok(), await response.text()).toBeTruthy();
  await expect(page.getByRole("button", { name: "Save Changes" })).toBeHidden({ timeout: 10_000 });
}

export function expectStatsShape(stats: CollectionStats) {
  expect(typeof stats.totalGames).toBe("number");
  expect(typeof stats.ratedCount).toBe("number");
  expect(typeof stats.unratedCount).toBe("number");
  expect(typeof stats.withNotesCount).toBe("number");
  expect(stats.averageRating === null || typeof stats.averageRating === "number").toBeTruthy();
  expect(stats.byStatus.playing).toBeGreaterThanOrEqual(0);
  expect(stats.byStatus.complete).toBeGreaterThanOrEqual(0);
  expect(stats.byStatus.backlog).toBeGreaterThanOrEqual(0);
  expect(stats.byStatus.dropped).toBeGreaterThanOrEqual(0);
  expect(stats.totalGames).toBe(
    stats.byStatus.playing +
      stats.byStatus.complete +
      stats.byStatus.backlog +
      stats.byStatus.dropped
  );
  expect(stats.ratedCount + stats.unratedCount).toBe(stats.totalGames);
}
