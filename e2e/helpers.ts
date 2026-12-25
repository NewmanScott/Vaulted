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
  await expect(page.getByRole("heading", { name: "Vault Access" })).toBeVisible();
}

export async function registerAccount(page: Page, username: string, password = TEST_PASSWORD) {
  await openAuthModal(page);
  await page.getByRole("button", { name: "Create Account" }).first().click();
  await page.locator('input[autocomplete="username"]').fill(username);
  await page.locator('input[autocomplete="new-password"]').fill(password);
  await page.locator("form").getByRole("button", { name: "Create Account" }).click();
  await expect(page.getByRole("heading", { name: "Vault Access" })).toBeHidden({ timeout: 10_000 });
  await expect(page.getByRole("button", { name: "+ Add Game" })).toBeVisible();
}

export async function loginAccount(page: Page, username: string, password = TEST_PASSWORD) {
  await openAuthModal(page);
  await page.locator('input[autocomplete="username"]').fill(username);
  await page.locator('input[autocomplete="current-password"]').fill(password);
  await page.locator("form").getByRole("button", { name: "Login" }).click();
  await expect(page.getByRole("heading", { name: "Vault Access" })).toBeHidden({ timeout: 10_000 });
  await expect(page.getByRole("button", { name: "+ Add Game" })).toBeVisible();
}

export async function openUserMenu(page: Page, username: string) {
  await page.getByRole("button", { name: username }).click();
  await expect(page.getByRole("menuitem", { name: "Logout" })).toBeVisible();
}

export async function openAddGameModal(page: Page) {
  await page.getByRole("button", { name: "+ Add Game" }).click();
  await expect(page.getByRole("heading", { name: "Add Game" })).toBeVisible();
}

export async function retrieveGameFromSearch(page: Page, query: string, title: string) {
  await page.getByPlaceholder("Search...").fill(query);
  await expect(page.getByText(title, { exact: true })).toBeVisible({ timeout: 10_000 });

  const retrieve = page.getByRole("button", { name: `Add ${title} to collection` });
  const [response] = await Promise.all([
    page.waitForResponse(
      (res) => res.url().includes("/api/games") && res.request().method() === "POST"
    ),
    retrieve.click(),
  ]);

  expect(response.ok(), await response.text()).toBeTruthy();

  await expect(page.getByRole("heading", { name: "Add Game" })).toBeHidden({ timeout: 15_000 });
  await expect(page.getByRole("heading", { name: title, level: 3 })).toBeVisible({ timeout: 15_000 });
}

export function statusTab(page: Page, label: string) {
  return page
    .locator("div")
    .filter({ has: page.getByRole("button", { name: "All Games" }) })
    .getByRole("button", { name: label, exact: true });
}

export function uniqueIgdbId(): number {
  return 900_000_000 + Math.floor(Math.random() * 99_000_000);
}

export async function mockIgdbSearch(page: Page, games: Array<{
  igdbId: number;
  title: string;
  coverUrl?: string | null;
  releaseYear?: number | null;
}>) {
  await page.route("**/api/igdb/search", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(games),
    });
  });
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

export async function openStatsModal(page: Page, username: string): Promise<CollectionStats> {
  await openUserMenu(page, username);

  const [response] = await Promise.all([
    page.waitForResponse(
      (res) => res.url().includes("/api/games/stats") && res.request().method() === "GET"
    ),
    page.getByRole("menuitem", { name: "Stats" }).click(),
  ]);

  expect(response.ok(), await response.text()).toBeTruthy();
  await expect(page.getByRole("heading", { name: "Stats", exact: true })).toBeVisible();
  await expect(page.getByText("Loading stats")).toBeHidden({ timeout: 10_000 });

  return response.json() as Promise<CollectionStats>;
}

export function statCardValue(page: Page, label: string) {
  return statsModal(page)
    .locator("div.rounded-xl.border")
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator("p.text-2xl");
}

export function statusBreakdownCount(page: Page, label: string) {
  return statsModal(page)
    .getByText("By Status", { exact: true })
    .locator("xpath=following-sibling::div[1]")
    .locator("div")
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator("span.text-sm.font-bold");
}

export async function addGameWithStatus(
  page: Page,
  game: { igdbId: number; title: string; releaseYear?: number | null },
  status: GameStatus
) {
  await mockIgdbSearch(page, [{ ...game, coverUrl: null }]);
  await openAddGameModal(page);
  await page.getByPlaceholder("Search...").fill(game.title.split(" ")[0] ?? game.title);
  await expect(page.getByText(game.title, { exact: true })).toBeVisible({ timeout: 10_000 });

  if (status !== "playing") {
    await page.getByRole("button", { name: STATUS_LABELS[status], exact: true }).last().click();
  }

  const retrieve = page.getByRole("button", { name: `Add ${game.title} to collection` });
  const [response] = await Promise.all([
    page.waitForResponse(
      (res) => res.url().includes("/api/games") && res.request().method() === "POST"
    ),
    retrieve.click(),
  ]);

  expect(response.ok(), await response.text()).toBeTruthy();
  await expect(page.getByRole("heading", { name: "Add Game" })).toBeHidden({ timeout: 15_000 });
}

export async function editGame(
  page: Page,
  title: string,
  updates: { rating?: number | null; status?: GameStatus; notes?: string }
) {
  await page.getByRole("button", { name: "All Games" }).click();
  await page.getByRole("button", { name: `Edit ${title}` }).click();

  const editModal = page.locator("div.max-w-2xl.rounded-2xl").filter({
    has: page.getByRole("heading", { name: title, exact: true, level: 2 }),
  });
  await expect(editModal.getByRole("button", { name: "Save Changes" })).toBeVisible();

  if (updates.rating !== undefined) {
    const ratingButton = updates.rating === null ? "NR" : String(updates.rating);
    await editModal.getByRole("button", { name: ratingButton, exact: true }).click();
  }

  if (updates.status) {
    await editModal.getByRole("button", { name: STATUS_LABELS[updates.status], exact: true }).click();
  }

  if (updates.notes !== undefined) {
    await editModal.locator("textarea").fill(updates.notes);
  }

  const [response] = await Promise.all([
    page.waitForResponse(
      (res) => /\/api\/games\/[^/]+$/.test(res.url()) && res.request().method() === "PATCH"
    ),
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
