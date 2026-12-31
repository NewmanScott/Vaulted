import { test, expect, type Page } from "@playwright/test";
import { addGameWithStatus, registerAccount, showList, uniqueUsername, waitForPatch } from "./helpers";

const SEVERAL = "Playwright Test Game";
const ONE = "Stats Refresh Game";
const NONE = "Vault Bottom Pick";

const dialog = (page: Page) => page.getByRole("dialog");
const platform = (page: Page) => dialog(page).getByRole("combobox", { name: "Platform", exact: true });
const chosen = (page: Page) => platform(page).locator("option:checked");

/** Adds the title, reloads so what shows came from the server, and opens Edit Game. */
async function addAndEdit(page: Page, title: string) {
  await page.goto("/");
  await registerAccount(page, uniqueUsername("plat"));
  await addGameWithStatus(page, title, "backlog");
  await reopen(page, title);
}

async function reopen(page: Page, title: string) {
  await page.reload();
  await showList(page);
  await page.getByRole("button", { name: `Edit ${title}` }).click();
  await expect(dialog(page).getByRole("heading", { name: title, level: 2 })).toBeVisible();
}

async function save(page: Page) {
  const [response] = await Promise.all([
    waitForPatch(page),
    dialog(page).getByRole("button", { name: "Save Changes" }).click(),
  ]);
  expect(response.ok()).toBeTruthy();
  await expect(dialog(page)).toBeHidden();
}

test.describe("Platform and Genres", () => {
  test("Edit Game shows the Genres, and sets and clears Platform", async ({ page }) => {
    await addAndEdit(page, SEVERAL);
    await expect(dialog(page).getByText("Role-playing (RPG), Adventure")).toBeVisible();
    await expect(chosen(page)).toHaveText("Not set");
    await expect(platform(page).locator("option")).toHaveText([
      "Not set",
      "PC (Microsoft Windows)",
      "Nintendo Switch",
      "PlayStation 5",
    ]);

    await platform(page).selectOption("Nintendo Switch");
    await save(page);
    await reopen(page, SEVERAL);
    await expect(chosen(page)).toHaveText("Nintendo Switch");

    await platform(page).selectOption("Not set");
    await save(page);
    await reopen(page, SEVERAL);
    await expect(chosen(page)).toHaveText("Not set");
  });

  test("a sole available platform is filled in on adding", async ({ page }) => {
    await addAndEdit(page, ONE);
    await expect(chosen(page)).toHaveText("Nintendo Switch");
  });

  test("a Game with no known platforms says so, offers no choice and can still be edited", async ({ page }) => {
    await addAndEdit(page, NONE);
    await expect(dialog(page).getByText("No available platforms are known for this game.")).toBeVisible();
    await expect(platform(page)).toHaveCount(0);

    await dialog(page).getByLabel("Notes").fill("Still editable");
    await save(page);
  });

  test("Platform works by keyboard, and an unsaved one asks before it is discarded", async ({ page }) => {
    await addAndEdit(page, SEVERAL);
    await dialog(page).getByLabel("Finished", { exact: true }).focus();
    // Past the date's own parts and picker button, to the next field.
    await expect(async () => {
      await page.keyboard.press("Tab");
      await expect(platform(page)).toBeFocused({ timeout: 100 });
    }).toPass();
    await page.keyboard.press("P");
    await expect(chosen(page)).toHaveText("PC (Microsoft Windows)");

    await page.keyboard.press("Escape");
    await expect(dialog(page).getByText("Discard changes?")).toBeVisible();
    await dialog(page).getByRole("button", { name: "Keep editing" }).click();
    await expect(platform(page)).toBeFocused();

    await platform(page).selectOption("Not set");
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
  });

  test("Platform fits on a phone", async ({ page }) => {
    await addAndEdit(page, SEVERAL);
    await page.setViewportSize({ width: 375, height: 740 });
    await platform(page).scrollIntoViewIfNeeded();
    const box = (await platform(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    expect(box.height).toBeGreaterThanOrEqual(44);
  });
});
