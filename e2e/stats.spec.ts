import { test, expect, type Page } from "@playwright/test";
import {
  addGameWithStatus,
  editGame,
  expectStatsShape,
  openStatsModal,
  registerAccount,
  statCardValue,
  statsModal,
  statusBreakdownCount,
  uniqueUsername,
} from "./helpers";

/** Adds these Games through the API, rating those that have a Rating. */
async function seed(page: Page, games: { platforms?: object[]; genres?: object[]; rating?: number }[]) {
  const token = await page.evaluate(() => localStorage.getItem("vaulted_token"));
  const headers = { Authorization: `Bearer ${token}` };
  for (const [index, { rating, ...lists }] of games.entries()) {
    const added = await page.request.post("/api/games", {
      headers,
      data: { igdbId: 700_000 + index, title: `Game ${index + 1}`, status: "backlog", ...lists },
    });
    expect(added.ok(), await added.text()).toBeTruthy();
    if (rating === undefined) continue;
    const { _id } = await added.json();
    const rated = await page.request.patch(`/api/games/${_id}`, { headers, data: { rating } });
    expect(rated.ok(), await rated.text()).toBeTruthy();
  }
}

function breakdown(page: Page, name: "Platform" | "Genre") {
  return statsModal(page).getByRole("table", { name: `By ${name}` });
}

/** Each row of a breakdown as [name, count, average]. */
async function expectRows(page: Page, name: "Platform" | "Genre", rows: string[][]) {
  await expect
    .poll(() =>
      breakdown(page, name)
        .locator("tbody tr")
        .evaluateAll((all) => all.map((row) => [...row.children].map((cell) => cell.textContent)))
    )
    .toEqual(rows);
}

test.describe("Stats", () => {
  test.describe.configure({ timeout: 60_000 });
  test("shows zero state for an empty collection", async ({ page }) => {
    const username = uniqueUsername("stats_empty");

    await page.goto("/");
    await registerAccount(page, username);

    const apiStats = await openStatsModal(page, username);
    expectStatsShape(apiStats);

    expect(apiStats.totalGames).toBe(0);
    expect(apiStats.ratedCount).toBe(0);
    expect(apiStats.withNotesCount).toBe(0);
    expect(apiStats.averageRating).toBeNull();
    expect(apiStats.topRated).toBeNull();
    expect(apiStats.bottomRated).toBeNull();

    await expect(statCardValue(page, "Total Games")).toHaveText("0");
    await expect(statCardValue(page, "Average Rating")).toHaveText("—");
    await expect(statCardValue(page, "Rated")).toHaveText("0");
    await expect(statCardValue(page, "With Notes")).toHaveText("0");
    await expect(statusBreakdownCount(page, "Playing")).toHaveText("0");
    await expect(statusBreakdownCount(page, "Complete")).toHaveText("0");
    await expect(statusBreakdownCount(page, "Backlog")).toHaveText("0");
    await expect(statusBreakdownCount(page, "Dropped")).toHaveText("0");
    await expect(statsModal(page).getByRole("table")).toHaveCount(0);
  });

  test("breaks Games down by Platform and Genre, with Rating averages and Not set", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("stats_break"));
    const pc = { id: 6, name: "PC (Microsoft Windows)" };
    const nintendoSwitch = { id: 130, name: "Nintendo Switch" };
    const puzzle = { id: 9, name: "Puzzle" };
    const adventure = { id: 31, name: "Adventure" };
    await seed(page, [
      { platforms: [pc], genres: [puzzle, adventure], rating: 0 },
      { platforms: [pc], genres: [adventure], rating: 7 },
      { platforms: [pc], genres: [adventure] },
      { platforms: [nintendoSwitch] },
      { platforms: [pc, nintendoSwitch], rating: 9 },
      {},
    ]);

    await openStatsModal(page);

    await expectRows(page, "Platform", [
      ["PC (Microsoft Windows)", "3", "3.5 / 10"],
      ["Nintendo Switch", "1", ""],
      ["Not set", "2", "9.0 / 10"],
    ]);
    await expectRows(page, "Genre", [
      ["Adventure", "3", "3.5 / 10"],
      ["Puzzle", "1", "0.0 / 10"],
      ["Not set", "3", "9.0 / 10"],
    ]);
    await expect(breakdown(page, "Genre")).toHaveAccessibleDescription(/several Genres counts once in each/);
    await expect(statsModal(page).getByRole("button", { name: /^Show/ })).toHaveCount(0);
  });

  test("shows the top five Genres and the rest on request, by keyboard at 375px", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 740 });
    await page.goto("/");
    await registerAccount(page, uniqueUsername("stats_long"));
    const genre = (n: number) => ({ id: n, name: n === 1 ? "Hack and slash/Beat 'em up" : `Genre ${n}` });
    // Genre 1 is on seven Games, Genre 2 on six, and so on.
    const games = Array.from({ length: 7 }, (_, i) => ({
      genres: Array.from({ length: 7 - i }, (_, n) => genre(n + 1)),
      rating: 10,
    }));
    await seed(page, [...games, {}]);
    await openStatsModal(page);

    const row = (n: number) => [genre(n).name, String(8 - n), "10.0 / 10"];
    const top = [1, 2, 3, 4, 5].map(row);
    const notSet = ["Not set", "1", ""];
    await expectRows(page, "Genre", [...top, notSet]);

    const showAll = statsModal(page).getByRole("button", { name: "Show all 7 Genres" });
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(showAll).toBeFocused();
    await page.keyboard.press("Enter");
    await expectRows(page, "Genre", [...top, row(6), row(7), notSet]);

    const box = (await breakdown(page, "Genre").boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    const overflows = await breakdown(page, "Genre").evaluate((el) => {
      const scroller = el.closest(".overflow-y-auto")!;
      return scroller.scrollWidth > scroller.clientWidth;
    });
    expect(overflows).toBe(false);

    const showFewer = statsModal(page).getByRole("button", { name: "Show fewer Genres" });
    await expect(showFewer).toBeFocused();
    // Not boundingBox, which the opening scale animation shrinks.
    expect(await showFewer.evaluate((el) => (el as HTMLElement).offsetHeight)).toBeGreaterThanOrEqual(44);
    await page.keyboard.press("Enter");
    await expectRows(page, "Genre", [...top, notSet]);
  });

  test("counts games by status", async ({ page }) => {
    const username = uniqueUsername("stats_status");

    await page.goto("/");
    await registerAccount(page, username);

    await addGameWithStatus(page, "Stats Playing Game", "playing");
    await addGameWithStatus(page, "Stats Complete Game", "complete");
    await addGameWithStatus(page, "Stats Backlog Game", "backlog");
    await addGameWithStatus(page, "Stats Dropped Game", "dropped");

    const apiStats = await openStatsModal(page, username);
    expectStatsShape(apiStats);

    expect(apiStats.totalGames).toBe(4);
    expect(apiStats.byStatus.playing).toBe(1);
    expect(apiStats.byStatus.complete).toBe(1);
    expect(apiStats.byStatus.backlog).toBe(1);
    expect(apiStats.byStatus.dropped).toBe(1);

    await expect(statCardValue(page, "Total Games")).toHaveText("4");
    await expect(statusBreakdownCount(page, "Playing")).toHaveText("1");
    await expect(statusBreakdownCount(page, "Complete")).toHaveText("1");
    await expect(statusBreakdownCount(page, "Backlog")).toHaveText("1");
    await expect(statusBreakdownCount(page, "Dropped")).toHaveText("1");
  });

  test("shows average rating, top rated, and bottom rated games", async ({ page }) => {
    const username = uniqueUsername("stats_rating");

    await page.goto("/");
    await registerAccount(page, username);

    await addGameWithStatus(page, "Stats Rated Alpha", "playing");
    await addGameWithStatus(page, "Stats Rated Beta", "complete");

    await editGame(page, "Stats Rated Alpha", { rating: 8 });
    await editGame(page, "Stats Rated Beta", { rating: 6 });

    const apiStats = await openStatsModal(page, username);
    expectStatsShape(apiStats);

    expect(apiStats.totalGames).toBe(2);
    expect(apiStats.ratedCount).toBe(2);
    expect(apiStats.unratedCount).toBe(0);
    expect(apiStats.averageRating).toBe(7);
    expect(apiStats.topRated).toEqual({ title: "Stats Rated Alpha", rating: 8 });
    expect(apiStats.bottomRated).toEqual({ title: "Stats Rated Beta", rating: 6 });

    await expect(statCardValue(page, "Total Games")).toHaveText("2");
    await expect(statCardValue(page, "Rated")).toHaveText("2");
    await expect(statCardValue(page, "Average Rating")).toHaveText("7.0 / 10");
    await expect(statsModal(page).getByText("Top Rated", { exact: true })).toBeVisible();
    await expect(statsModal(page).getByText("Bottom Rated", { exact: true })).toBeVisible();
    await expect(statsModal(page).getByText("Stats Rated Alpha")).toBeVisible();
    await expect(statsModal(page).getByText("Stats Rated Beta")).toBeVisible();
    await expect(statsModal(page).getByText("8 / 10")).toBeVisible();
    await expect(statsModal(page).getByText("6 / 10")).toBeVisible();
  });

  test("shows bottom rated when only one game is rated", async ({ page }) => {
    const username = uniqueUsername("stats_bottom");

    await page.goto("/");
    await registerAccount(page, username);

    await addGameWithStatus(page, "Vault Bottom Pick", "playing");
    await editGame(page, "Vault Bottom Pick", { rating: 4 });

    const apiStats = await openStatsModal(page, username);
    expectStatsShape(apiStats);

    expect(apiStats.ratedCount).toBe(1);
    expect(apiStats.topRated).toEqual({ title: "Vault Bottom Pick", rating: 4 });
    expect(apiStats.bottomRated).toEqual({ title: "Vault Bottom Pick", rating: 4 });

    await expect(statsModal(page).getByText("Bottom Rated", { exact: true })).toBeVisible();
    const bottomCard = statsModal(page)
      .getByText("Bottom Rated", { exact: true })
      .locator("xpath=following-sibling::dd[1]");
    await expect(bottomCard.getByText("Vault Bottom Pick")).toBeVisible();
    await expect(bottomCard.getByText("4 / 10")).toBeVisible();
  });

  test("counts games with notes", async ({ page }) => {
    const username = uniqueUsername("stats_notes");

    await page.goto("/");
    await registerAccount(page, username);

    await addGameWithStatus(page, "Stats Notes One", "playing");
    await addGameWithStatus(page, "Stats Notes Two", "backlog");

    await editGame(page, "Stats Notes One", { notes: "Great combat system" });
    await editGame(page, "Stats Notes Two", { notes: "   " });

    const apiStats = await openStatsModal(page, username);
    expectStatsShape(apiStats);

    expect(apiStats.totalGames).toBe(2);
    expect(apiStats.withNotesCount).toBe(1);

    await expect(statCardValue(page, "With Notes")).toHaveText("1");
  });

  test("reloads fresh stats each time the modal opens", async ({ page }) => {
    const username = uniqueUsername("stats_refresh");

    await page.goto("/");
    await registerAccount(page, username);

    let apiStats = await openStatsModal(page, username);
    expect(apiStats.totalGames).toBe(0);
    await statsModal(page).getByRole("button").first().click();

    await addGameWithStatus(page, "Stats Refresh Game", "playing");

    apiStats = await openStatsModal(page, username);
    expectStatsShape(apiStats);
    expect(apiStats.totalGames).toBe(1);
    expect(apiStats.byStatus.playing).toBe(1);
    await expect(statCardValue(page, "Total Games")).toHaveText("1");
  });

  test("closes from the overlay and close button", async ({ page }) => {
    const username = uniqueUsername("stats_close");

    await page.goto("/");
    await registerAccount(page, username);
    await openStatsModal(page, username);

    await statsModal(page).locator("button").first().click();
    await expect(page.getByRole("heading", { name: "Stats", exact: true })).toBeHidden();

    await openStatsModal(page, username);
    await page.locator("div.fixed.inset-0").first().click({ position: { x: 5, y: 5 } });
    await expect(page.getByRole("heading", { name: "Stats", exact: true })).toBeHidden();
  });
});
