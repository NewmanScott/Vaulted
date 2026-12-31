import { test, expect, type Page } from "@playwright/test";
import { addGameWithStatus, editGame, openStats, registerAccount, seedGames, showList, statCardValue, uniqueUsername, waitForPatch } from "./helpers";

const section = (page: Page) => page.locator("main").getByRole("region", { name: "Your year" });
const figure = (page: Page, label: string) =>
  section(page).getByRole("term").filter({ hasText: new RegExp(`^${label}$`) }).locator("xpath=following-sibling::dd[1]");
/** A month's count. Its label also holds the short name that shows. */
const month = (page: Page, name: string) =>
  section(page).getByRole("term").filter({ hasText: new RegExp(`^${name}`) }).locator("xpath=following-sibling::dd[1]");

async function setDates(page: Page, title: string, startedOn: string, finishedOn: string) {
  await showList(page);
  await page.getByRole("button", { name: `Edit ${title}` }).click();
  const edit = page.getByRole("dialog", { name: title });
  await edit.getByLabel("Started", { exact: true }).fill(startedOn);
  await edit.getByLabel("Finished", { exact: true }).fill(finishedOn);
  const [response] = await Promise.all([
    waitForPatch(page),
    edit.getByRole("button", { name: "Save Changes" }).click(),
  ]);
  expect(response.ok()).toBeTruthy();
  await expect(edit).toBeHidden();
}

test.describe("Year in review", () => {
  test.describe.configure({ timeout: 60_000 });

  test("sums up each year, switches between them, and ignores a Dropped Game's Finished date", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("year"));
    await addGameWithStatus(page, "Stats Rated Alpha", "complete");
    await addGameWithStatus(page, "Stats Rated Beta", "complete");
    await addGameWithStatus(page, "Stats Complete Game", "complete");
    await addGameWithStatus(page, "Stats Notes One", "complete");
    await addGameWithStatus(page, "Stats Dropped Game", "dropped");
    await editGame(page, "Stats Rated Alpha", { rating: 8 });
    await editGame(page, "Stats Dropped Game", { rating: 10 });
    await setDates(page, "Stats Rated Alpha", "2025-12-29", "2025-12-31");
    await setDates(page, "Stats Rated Beta", "", "2025-01-01");
    await setDates(page, "Stats Complete Game", "", "2023-06-15");
    await setDates(page, "Stats Dropped Game", "2024-01-01", "2024-02-01");

    await openStats(page);
    const year = section(page).getByRole("combobox", { name: "Year" });
    await expect(year).toHaveValue("2025");
    await expect(year.getByRole("option")).toHaveText(["2025", "2023"]);
    await expect(figure(page, "Finished")).toHaveText("2");
    await expect(figure(page, "Average time to finish")).toHaveText("2 days");
    await expect(figure(page, "Only Game timed")).toHaveText("2 days");
    await expect(figure(page, "Fastest")).toHaveCount(0);
    await expect(figure(page, "Slowest")).toHaveCount(0);
    await expect(section(page).getByRole("link", { name: "Stats Rated Alpha" })).toHaveCount(1);
    await expect(month(page, "January")).toHaveText("1");
    await expect(month(page, "June")).toHaveText("0");
    await expect(month(page, "December")).toHaveText("1");
    await expect(section(page).getByRole("listitem")).toHaveText(["Stats Rated Alpha8 / 10"]);
    await expect(section(page).getByText("1 Complete Game has no Finished date, so it isn't counted as finished.")).toBeVisible();

    await page.setViewportSize({ width: 375, height: 740 });
    const columns = await section(page).getByRole("definition").filter({ hasText: /^\d+$/ }).evaluateAll((all) =>
      all.slice(-12).map((el) => {
        const { left, right, top } = el.getBoundingClientRect();
        return { left, right, top, clipped: el.scrollWidth > el.clientWidth };
      })
    );
    expect(columns).toHaveLength(12);
    expect(new Set(columns.map(({ top }) => top)).size).toBe(1);
    for (const [i, column] of columns.entries()) {
      expect(column.left).toBeGreaterThanOrEqual(i === 0 ? 0 : columns[i - 1].right);
      expect(column.right).toBeLessThanOrEqual(375);
      expect(column.clipped).toBe(false);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

    await year.selectOption("2023");
    await expect(figure(page, "Finished")).toHaveText("1");
    await expect(month(page, "June")).toHaveText("1");
    await expect(month(page, "December")).toHaveText("0");
    await expect(figure(page, "Average time to finish")).toHaveCount(0);
    await expect(section(page).getByRole("listitem")).toHaveCount(0);
  });

  test("links the fastest and slowest Game to their Title pages, at 375px", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("year_timed"));
    await addGameWithStatus(page, "Stats Rated Alpha", "complete");
    await addGameWithStatus(page, "Stats Rated Beta", "complete");
    await setDates(page, "Stats Rated Alpha", "2025-03-01", "2025-03-02");
    await setDates(page, "Stats Rated Beta", "2025-01-01", "2025-02-01");
    await page.setViewportSize({ width: 375, height: 740 });
    await openStats(page);

    await expect(figure(page, "Fastest")).toHaveText("1 day");
    await expect(figure(page, "Slowest")).toHaveText("31 days");
    const slowest = section(page).getByRole("link", { name: "Stats Rated Beta" });
    expect((await slowest.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await expect(section(page).getByRole("link", { name: "Stats Rated Alpha" })).toHaveAttribute("href", "/titles/1007");
    await slowest.click();
    await expect(page.getByRole("heading", { level: 2, name: "Stats Rated Beta" })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/titles/1008");
  });

  test("explains what to do when no Game counts", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("year_empty"));
    await addGameWithStatus(page, "Stats Playing Game", "playing");
    await openStats(page);
    await expect(section(page).getByText("No finished Games to show yet")).toBeVisible();
    await expect(section(page).getByText("add a Finished date to a Complete Game")).toBeVisible();
    await expect(section(page).getByRole("combobox")).toHaveCount(0);
    await expect(section(page).getByText("no Finished date")).toHaveCount(0);
  });

  test("shows the rest of the page when it can't be loaded, and offers another try", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("year_fail"));
    await seedGames(page, 1);
    let down = true;
    await page.route("**/api/games/year-in-review", (route) =>
      down ? route.fulfill({ status: 500, json: { error: "The calendar fell over." } }) : route.fallback()
    );
    await openStats(page);
    await expect(section(page).getByRole("alert")).toContainText("The calendar fell over.");
    await expect(statCardValue(page, "Total Games")).toHaveText("1");

    down = false;
    await section(page).getByRole("button", { name: "Try again" }).click();
    await expect(section(page).getByText("No finished Games to show yet")).toBeVisible();
    await expect(section(page).getByRole("alert")).toHaveCount(0);
    await expect(section(page)).toBeFocused();
  });
});
