import { test, expect, type Page } from "@playwright/test";
import { addGameWithStatus, editGame, openStats, registerAccount, showList, uniqueUsername, waitForPatch } from "./helpers";

const dialog = (page: Page) => page.getByRole("dialog", { name: "Year in review" });
const figure = (page: Page, label: string) =>
  dialog(page).getByRole("term").filter({ hasText: new RegExp(`^${label}$`) }).locator("xpath=following-sibling::dd[1]");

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

async function openYearInReview(page: Page) {
  await openStats(page);
  await page.locator("main").getByRole("button", { name: "Year in review" }).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByText("Loading your years")).toBeHidden();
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

    await openYearInReview(page);
    const year = dialog(page).getByRole("combobox", { name: "Year" });
    await expect(year).toHaveValue("2025");
    await expect(year.getByRole("option")).toHaveText(["2025", "2023"]);
    await expect(figure(page, "Finished")).toHaveText("2");
    await expect(figure(page, "Average time to finish")).toHaveText("2 days");
    await expect(figure(page, "January")).toHaveText("1");
    await expect(figure(page, "June")).toHaveText("0");
    await expect(figure(page, "December")).toHaveText("1");
    await expect(dialog(page).getByRole("listitem")).toHaveText(["Stats Rated Alpha8 / 10"]);
    await expect(dialog(page).getByText("1 Complete Game has no Finished date, so it isn't counted.")).toBeVisible();

    await page.setViewportSize({ width: 375, height: 740 });
    const overflow = await dialog(page).evaluate((panel) =>
      [panel, ...panel.querySelectorAll("*")].filter((el) => {
        const { left, right } = el.getBoundingClientRect();
        return left < 0 || right > 375;
      }).length
    );
    expect(overflow).toBe(0);

    await year.selectOption("2023");
    await expect(figure(page, "Finished")).toHaveText("1");
    await expect(figure(page, "June")).toHaveText("1");
    await expect(figure(page, "December")).toHaveText("0");
    await expect(figure(page, "Average time to finish")).toHaveCount(0);
    await expect(dialog(page).getByRole("listitem")).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    await expect(page.locator("main").getByRole("button", { name: "Year in review" })).toBeFocused();
  });

  test("explains what to do when no Game counts", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("year_empty"));
    await addGameWithStatus(page, "Stats Playing Game", "playing");
    await openYearInReview(page);
    await expect(dialog(page).getByText("No finished Games to show yet")).toBeVisible();
    await expect(dialog(page).getByRole("combobox")).toHaveCount(0);
    await expect(dialog(page).getByText("no Finished date")).toHaveCount(0);
  });
});
