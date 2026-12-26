import { test, expect } from "@playwright/test";
import {
  addGameWithStatus,
  expectAddedInPalette,
  finishAddingGames,
  openAddGameModal,
  registerAccount,
  retrieveGameFromSearch,
  searchResultRow,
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
    await expectAddedInPalette(page, "Backlog Game");
    await finishAddingGames(page);
    await expect(page.getByRole("heading", { name: "Backlog Game", level: 3 })).toBeVisible({ timeout: 15_000 });

    await statusTab(page, "Playing").click();
    await expect(page.getByRole("heading", { name: "Backlog Game", level: 3 })).toBeHidden();
    await expect(page.getByText("Nothing marked Playing yet.")).toBeVisible();

    await statusTab(page, "Backlog").click();
    await expect(page.getByRole("heading", { name: "Backlog Game", level: 3 })).toBeVisible();
  });

  test("adds several Games in one visit, then closes with Escape", async ({ page }) => {
    await openAddGameModal(page);
    await page.getByRole("searchbox", { name: "Search for a game to add" }).fill("Stats Notes");
    await expect(page.getByText("Stats Notes Two", { exact: true })).toBeVisible({ timeout: 10_000 });

    await page.getByRole("button", { name: "Add Stats Notes One to collection" }).click();
    await expectAddedInPalette(page, "Stats Notes One");
    await expect(searchResultRow(page, "Stats Notes One").getByText("In Collection · Playing")).toBeVisible();
    // The button that was clicked keeps focus, so the keyboard can carry on from it.
    await expect(page.getByRole("button", { name: "Stats Notes One added to collection" })).toBeFocused();

    await searchResultStatus(page, "Stats Notes Two", "backlog").click();
    await page.getByRole("button", { name: "Add Stats Notes Two to collection" }).click();
    await expectAddedInPalette(page, "Stats Notes Two");
    await expect(page.getByRole("dialog").getByText("2 added")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(page.getByRole("heading", { name: "Add Game" })).toBeHidden();
    await expect(page.getByText("Added 2 Games.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Stats Notes One", level: 3 })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("heading", { name: "Stats Notes Two", level: 3 })).toBeVisible();
  });

  test("marks a search result already in the Collection and won't add it again", async ({ page }) => {
    await addGameWithStatus(page, "Backlog Game", "backlog");

    await openAddGameModal(page);
    await page.getByRole("searchbox", { name: "Search for a game to add" }).fill("Backlog");
    const row = searchResultRow(page, "Backlog Game");
    await expect(row.getByText("In Collection · Backlog")).toBeVisible({ timeout: 10_000 });
    const add = page.getByRole("button", { name: "Add Backlog Game to collection" });
    await expect(add).toBeDisabled();

    let posted = false;
    page.on("request", (req) => {
      if (req.url().endsWith("/api/games") && req.method() === "POST") posted = true;
    });
    await add.click({ force: true });
    await expect(row.getByRole("alert")).toHaveCount(0);
    expect(posted).toBe(false);
  });

  test("shows a failed Add on the row it belongs to", async ({ page }) => {
    await page.route("**/api/games", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 500, json: { error: "The vault door is stuck." } })
        : route.fallback()
    );

    await openAddGameModal(page);
    await page.getByRole("searchbox", { name: "Search for a game to add" }).fill("Stats Notes");
    await expect(page.getByText("Stats Notes Two", { exact: true })).toBeVisible({ timeout: 10_000 });
    await page.getByRole("button", { name: "Add Stats Notes Two to collection" }).click();

    await expect(searchResultRow(page, "Stats Notes Two").getByRole("alert")).toHaveText("The vault door is stuck.");
    await expect(searchResultRow(page, "Stats Notes One").getByRole("alert")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add Stats Notes Two to collection" })).toBeEnabled();
  });
});
