import { test, expect } from "@playwright/test";
import {
  mockIgdbSearch,
  openAddGameModal,
  registerAccount,
  retrieveGameFromSearch,
  statusTab,
  uniqueIgdbId,
  uniqueUsername,
} from "./helpers";

test.describe("Games", () => {
  test.beforeEach(async ({ page }) => {
    const username = uniqueUsername("games");
    await page.goto("/");
    await registerAccount(page, username);
  });

  test("adds a game from IGDB search", async ({ page }) => {
    const gameTitle = "Playwright Test Game";
    const igdbId = uniqueIgdbId();

    await mockIgdbSearch(page, [
      {
        igdbId,
        title: gameTitle,
        coverUrl: null,
        releaseYear: 2024,
      },
    ]);

    await openAddGameModal(page);
    await retrieveGameFromSearch(page, "Playwright", gameTitle);
  });

  test("filters games by status tab", async ({ page }) => {
    await mockIgdbSearch(page, [{ igdbId: uniqueIgdbId(), title: "Backlog Game", releaseYear: 2020 }]);

    await openAddGameModal(page);
    await page.getByPlaceholder("Search...").fill("Backlog");
    await expect(page.getByText("Backlog Game", { exact: true })).toBeVisible({ timeout: 10_000 });
    await page.getByRole("button", { name: "Backlog" }).last().click();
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
