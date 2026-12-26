import { test, expect } from "@playwright/test";
import {
  openAddGameModal,
  registerAccount,
  retrieveGameFromSearch,
  searchResultStatus,
  statusTab,
  uniqueUsername,
} from "./helpers";

test.describe("Games", () => {
  test.beforeEach(async ({ page }) => {
    const username = uniqueUsername("games");
    await page.goto("/");
    await registerAccount(page, username);
  });

  test("adds a game from Catalog search", async ({ page }) => {
    const gameTitle = "Playwright Test Game";

    await openAddGameModal(page);
    await retrieveGameFromSearch(page, "Playwright", gameTitle);
  });

  test("shows an added Game when already on its Status filter", async ({ page }) => {
    await statusTab(page, "Playing").click();
    await expect(page.getByText("Nothing marked Playing yet.")).toBeVisible();

    await openAddGameModal(page);
    await retrieveGameFromSearch(page, "Playwright", "Playwright Test Game");
  });

  test("filters games by status tab", async ({ page }) => {
    await openAddGameModal(page);
    await page.getByRole("searchbox", { name: "Search for a game to add" }).fill("Backlog");
    await expect(page.getByText("Backlog Game", { exact: true })).toBeVisible({ timeout: 10_000 });
    await searchResultStatus(page, "Backlog Game", "backlog").click();
    const retrieve = page.getByRole("button", { name: "Add Backlog Game to collection" });
    const [response] = await Promise.all([
      page.waitForResponse(
        (res) => res.url().includes("/api/games") && res.request().method() === "POST"
      ),
      retrieve.click(),
    ]);
    expect(response.ok(), await response.text()).toBeTruthy();
    await expect(page.getByRole("heading", { name: "Add Game" })).toBeHidden({ timeout: 15_000 });
    await expect(page.getByRole("heading", { name: "Backlog Game", level: 3 })).toBeVisible({ timeout: 15_000 });

    await statusTab(page, "Playing").click();
    await expect(page.getByRole("heading", { name: "Backlog Game", level: 3 })).toBeHidden();
    await expect(page.getByText("Nothing marked Playing yet.")).toBeVisible();

    await statusTab(page, "Backlog").click();
    await expect(page.getByRole("heading", { name: "Backlog Game", level: 3 })).toBeVisible();
  });
});
