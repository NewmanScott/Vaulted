import { test, expect } from "@playwright/test";
import {
  addGameWithStatus,
  editGame,
  expectStatsShape,
  openStatsModal,
  registerAccount,
  statCardValue,
  statsModal,
  statusBreakdownCount,
  uniqueIgdbId,
  uniqueUsername,
} from "./helpers";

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
  });

  test("counts games by status", async ({ page }) => {
    const username = uniqueUsername("stats_status");

    await page.goto("/");
    await registerAccount(page, username);

    await addGameWithStatus(
      page,
      { igdbId: uniqueIgdbId(), title: "Stats Playing Game", releaseYear: 2024 },
      "playing"
    );
    await addGameWithStatus(
      page,
      { igdbId: uniqueIgdbId(), title: "Stats Complete Game", releaseYear: 2023 },
      "complete"
    );
    await addGameWithStatus(
      page,
      { igdbId: uniqueIgdbId(), title: "Stats Backlog Game", releaseYear: 2022 },
      "backlog"
    );
    await addGameWithStatus(
      page,
      { igdbId: uniqueIgdbId(), title: "Stats Dropped Game", releaseYear: 2021 },
      "dropped"
    );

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

    await addGameWithStatus(
      page,
      { igdbId: uniqueIgdbId(), title: "Stats Rated Alpha", releaseYear: 2024 },
      "playing"
    );
    await addGameWithStatus(
      page,
      { igdbId: uniqueIgdbId(), title: "Stats Rated Beta", releaseYear: 2023 },
      "complete"
    );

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

    await addGameWithStatus(
      page,
      { igdbId: uniqueIgdbId(), title: "Vault Bottom Pick", releaseYear: 2024 },
      "playing"
    );
    await editGame(page, "Vault Bottom Pick", { rating: 4 });

    const apiStats = await openStatsModal(page, username);
    expectStatsShape(apiStats);

    expect(apiStats.ratedCount).toBe(1);
    expect(apiStats.topRated).toEqual({ title: "Vault Bottom Pick", rating: 4 });
    expect(apiStats.bottomRated).toEqual({ title: "Vault Bottom Pick", rating: 4 });

    await expect(statsModal(page).getByText("Bottom Rated", { exact: true })).toBeVisible();
    const bottomCard = statsModal(page)
      .getByText("Bottom Rated", { exact: true })
      .locator("xpath=following-sibling::div[1]");
    await expect(bottomCard.getByText("Vault Bottom Pick")).toBeVisible();
    await expect(bottomCard.getByText("4 / 10")).toBeVisible();
  });

  test("counts games with notes", async ({ page }) => {
    const username = uniqueUsername("stats_notes");

    await page.goto("/");
    await registerAccount(page, username);

    await addGameWithStatus(
      page,
      { igdbId: uniqueIgdbId(), title: "Stats Notes One", releaseYear: 2024 },
      "playing"
    );
    await addGameWithStatus(
      page,
      { igdbId: uniqueIgdbId(), title: "Stats Notes Two", releaseYear: 2023 },
      "backlog"
    );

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

    await addGameWithStatus(
      page,
      { igdbId: uniqueIgdbId(), title: "Stats Refresh Game", releaseYear: 2024 },
      "playing"
    );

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
