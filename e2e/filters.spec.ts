import { test, expect, type Page } from "@playwright/test";
import { addGameWithStatus, openUserMenu, registerAccount, loginAccount, statusTab, uniqueUsername, waitForPatch } from "./helpers";

const PC = { id: 6, name: "PC (Microsoft Windows)" };
const SWITCH = { id: 130, name: "Nintendo Switch" };
const PUZZLE = { id: 9, name: "Puzzle" };
const ADVENTURE = { id: 31, name: "Adventure" };

const platform = (page: Page) => page.getByRole("combobox", { name: "Filter by Platform" });
const genre = (page: Page) => page.getByRole("combobox", { name: "Filter by Genre" });
const clear = (page: Page) => page.getByRole("button", { name: "Clear Platform and Genre filters" });
const chosen = (page: Page, filter: typeof platform) => filter(page).locator("option:checked");

async function expectTitles(page: Page, titles: string[]) {
  await expect(page.locator("main").getByRole("heading", { level: 3 })).toHaveText(titles);
}

/** Adds Games straight through the API, the first one last, so they show in this order. */
async function seed(page: Page, games: { title: string; status?: string; genres?: object[]; platforms?: object[] }[]) {
  const token = await page.evaluate(() => localStorage.getItem("vaulted_token"));
  for (const [index, game] of [...games.entries()].reverse()) {
    const response = await page.request.post("/api/games", {
      headers: { Authorization: `Bearer ${token}` },
      data: { igdbId: 800_000 + index, status: "backlog", genres: [], platforms: [], ...game },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
  }
  await page.reload();
  await expectTitles(page, games.slice(0, 12).map(({ title }) => title));
}

const GAMES = [
  { title: "Alpha", genres: [PUZZLE, ADVENTURE], platforms: [SWITCH] },
  { title: "Beta", status: "complete", genres: [ADVENTURE], platforms: [SWITCH] },
  { title: "Gamma", genres: [ADVENTURE], platforms: [PC] },
  { title: "Delta", genres: [PUZZLE], platforms: [PC, SWITCH] },
];

test.describe("Platform and Genre filters", () => {
  let username: string;

  test.beforeEach(async ({ page }) => {
    username = uniqueUsername("filt");
    await page.goto("/");
    await registerAccount(page, username);
  });

  test("filter alone, together, and with Status, search and sort; one button clears both", async ({ page }) => {
    await seed(page, GAMES);
    await expect(platform(page).locator("option")).toHaveText(["Any Platform", "Nintendo Switch", "PC (Microsoft Windows)"]);
    await expect(genre(page).locator("option")).toHaveText(["Any Genre", "Adventure", "Puzzle"]);
    await expect(clear(page)).toHaveCount(0);

    await platform(page).selectOption("Nintendo Switch");
    await expectTitles(page, ["Alpha", "Beta"]);
    await genre(page).selectOption("Puzzle");
    await expectTitles(page, ["Alpha"]);
    await platform(page).selectOption("Any Platform");
    await expectTitles(page, ["Alpha", "Delta"]);

    await genre(page).selectOption("Adventure");
    await page.getByRole("combobox", { name: "Sort collection" }).selectOption({ label: "A–Z" });
    await expectTitles(page, ["Alpha", "Beta", "Gamma"]);
    await statusTab(page, "Backlog").click();
    await expectTitles(page, ["Alpha", "Gamma"]);
    await page.locator("input[data-collection-search]:visible").fill("gam");
    await expectTitles(page, ["Gamma"]);

    await platform(page).selectOption("PC (Microsoft Windows)");
    await clear(page).click();
    await expect(chosen(page, platform)).toHaveText("Any Platform");
    await expect(chosen(page, genre)).toHaveText("Any Genre");
    await expect(page.locator("main")).toBeFocused();
    await expect(clear(page)).toHaveCount(0);
    // Status and search stay.
    await expectTitles(page, ["Gamma"]);
  });

  test("says when filters hide every Game, and clears them from there", async ({ page }) => {
    await seed(page, GAMES);
    await platform(page).selectOption("PC (Microsoft Windows)");
    await genre(page).selectOption("Puzzle");

    await expect(page.getByText("No games match your filters")).toBeVisible();
    await page.getByRole("button", { name: "Clear filters", exact: true }).click();
    await expectTitles(page, ["Alpha", "Beta", "Gamma", "Delta"]);
  });

  test("a Game leaves when its Platform is edited away, focus moves to the next, and the choices follow", async ({ page }) => {
    await seed(page, GAMES);
    await platform(page).selectOption("Nintendo Switch");
    await expectTitles(page, ["Alpha", "Beta"]);

    for (const [title, left] of [["Alpha", ["Beta"]], ["Beta", []]] as const) {
      await page.getByRole("button", { name: `Edit ${title}` }).click();
      const edit = page.getByRole("dialog", { name: title });
      await edit.getByRole("combobox", { name: "Platform", exact: true }).selectOption("Not set");
      await Promise.all([waitForPatch(page), edit.getByRole("button", { name: "Save Changes" }).click()]);
      await expectTitles(page, [...left]);
      await expect(left.length ? page.locator("[data-game-id]").getByRole("button").first() : page.locator("main")).toBeFocused();
    }

    // No Game has it now, but it still filters the view, so it still shows until it is cleared.
    await expect(chosen(page, platform)).toHaveText("Nintendo Switch");
    await clear(page).click();
    await expect(platform(page).locator("option")).toHaveText(["Any Platform", "PC (Microsoft Windows)"]);
  });

  test("keeps focus when a filter goes away with its last choice", async ({ page }) => {
    await seed(page, [{ title: "Alpha", platforms: [SWITCH] }]);
    await platform(page).selectOption("Nintendo Switch");
    await page.getByRole("button", { name: "Edit Alpha" }).click();
    const edit = page.getByRole("dialog", { name: "Alpha" });
    await edit.getByRole("combobox", { name: "Platform", exact: true }).selectOption("Not set");
    await edit.getByRole("button", { name: "Save Changes" }).click();
    await expect(page.getByText("No games match your filters")).toBeVisible();

    await platform(page).focus();
    await page.keyboard.press("A");
    await expect(platform(page)).toHaveCount(0);
    await expect(page.locator("main")).toBeFocused();
    await expectTitles(page, ["Alpha"]);
  });

  test("goes back a page when the last Game on the last page leaves", async ({ page }) => {
    await seed(page, Array.from({ length: 13 }, (_, n) => ({ title: `Game ${n + 1}`, platforms: [SWITCH] })));
    await platform(page).selectOption("Nintendo Switch");
    await page.getByRole("button", { name: "Page 2" }).click();
    await expectTitles(page, ["Game 13"]);

    // Changing a filter starts again from page 1.
    await platform(page).selectOption("Any Platform");
    await expect(page.getByText("Showing 1–12 of 13 games")).toBeVisible();
    await platform(page).selectOption("Nintendo Switch");
    await page.getByRole("button", { name: "Page 2" }).click();
    await expectTitles(page, ["Game 13"]);

    await page.getByRole("button", { name: "Edit Game 13" }).click();
    const edit = page.getByRole("dialog", { name: "Game 13" });
    await edit.getByRole("combobox", { name: "Platform", exact: true }).selectOption("Not set");
    await edit.getByRole("button", { name: "Save Changes" }).click();
    await expect(page.getByText("Showing 1–12 of 12 games")).toBeVisible();
  });

  test("don't show without anything to choose, then show an added Game a filter would have hidden", async ({ page }) => {
    await addGameWithStatus(page, "Vault Bottom Pick", "backlog");
    await expectTitles(page, ["Vault Bottom Pick"]);
    await expect(platform(page)).toHaveCount(0);
    await expect(genre(page)).toHaveCount(0);

    await addGameWithStatus(page, "Stats Refresh Game", "backlog");
    await platform(page).selectOption("Nintendo Switch");
    await genre(page).selectOption("Puzzle");
    await expectTitles(page, ["Stats Refresh Game"]);

    await addGameWithStatus(page, "Playwright Test Game", "backlog");
    await expect(page.getByText("Platform and Genre filters cleared.")).toBeVisible();
    await expectTitles(page, ["Playwright Test Game", "Stats Refresh Game", "Vault Bottom Pick"]);
    await expect(genre(page).locator("option")).toHaveText(["Any Genre", "Adventure", "Puzzle", "Role-playing (RPG)"]);
  });

  test("logging out clears both", async ({ page }) => {
    await seed(page, GAMES);
    await platform(page).selectOption("Nintendo Switch");
    await genre(page).selectOption("Puzzle");
    await expectTitles(page, ["Alpha"]);

    await openUserMenu(page, username);
    await page.getByRole("menuitem", { name: "Logout" }).click();
    await expect(platform(page)).toHaveCount(0);

    await loginAccount(page, username);
    await expectTitles(page, ["Alpha", "Beta", "Gamma", "Delta"]);
    await expect(chosen(page, platform)).toHaveText("Any Platform");
    await expect(chosen(page, genre)).toHaveText("Any Genre");
  });

  test("work by keyboard and fit a 375px screen", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 740 });
    await seed(page, GAMES);
    await statusTab(page, "Backlog").click();
    await expectTitles(page, ["Alpha", "Gamma", "Delta"]);

    await platform(page).focus();
    await page.keyboard.press("P");
    await expectTitles(page, ["Gamma"]);
    await expect(platform(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(genre(page)).toBeFocused();
    await page.keyboard.press("A");
    await expect(chosen(page, genre)).toHaveText("Adventure");

    const suggest = page.getByRole("button", { name: "Suggest a Game" });
    for (const control of [platform(page), genre(page), clear(page), suggest]) {
      const box = (await control.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(375);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

    await page.keyboard.press("Tab");
    await expect(clear(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expectTitles(page, ["Alpha", "Gamma", "Delta"]);
    await page.setViewportSize({ width: 1280, height: 720 });
  });
});
