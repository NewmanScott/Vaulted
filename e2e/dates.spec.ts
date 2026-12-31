import { test, expect, type Page } from "@playwright/test";
import { addGameWithStatus, registerAccount, showList, uniqueUsername, waitForPatch } from "./helpers";
import type { GameStatus } from "../src/types";

const TITLE = "Stats Playing Game";

// Noon UTC on 10 March is already 11 March here, so a UTC date would show up as the wrong day.
const TODAY = "2026-03-11";
test.use({ timezoneId: "Pacific/Kiritimati" });

function editDialog(page: Page) {
  return page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: TITLE, exact: true, level: 2 }) });
}

const started = (page: Page) => editDialog(page).getByLabel("Started", { exact: true });
const finished = (page: Page) => editDialog(page).getByLabel("Finished", { exact: true });

async function openEdit(page: Page) {
  await page.getByRole("button", { name: `Edit ${TITLE}` }).click();
  await expect(editDialog(page)).toBeVisible();
}

async function expectDates(page: Page, startedOn: string, finishedOn: string) {
  await expect(started(page)).toHaveValue(startedOn);
  await expect(finished(page)).toHaveValue(finishedOn);
}

async function pickInEdit(page: Page, status: string) {
  await editDialog(page).getByRole("button", { name: status, exact: true }).click();
}

async function save(page: Page) {
  const [response] = await Promise.all([
    waitForPatch(page),
    editDialog(page).getByRole("button", { name: "Save Changes" }).click(),
  ]);
  return response;
}

/** Saves, then loads the page again, so what shows next came from the server. */
async function saveAndReload(page: Page) {
  expect((await save(page)).ok()).toBeTruthy();
  await expect(editDialog(page)).toBeHidden();
  await page.reload();
}

/** Changes Status from the card, leaving any Rating question unanswered. */
async function changeOnCard(page: Page, status: string) {
  await page.getByRole("button", { name: new RegExp(`^Status: .+\\. Change Status of ${TITLE}$`) }).click();
  await Promise.all([
    waitForPatch(page),
    page.getByRole("menu").getByRole("menuitemradio", { name: status, exact: true }).click(),
  ]);
}

async function start(page: Page, status: GameStatus) {
  // The clock runs on from here, so toasts and animations behave as usual.
  await page.clock.install({ time: new Date("2026-03-10T12:00:00Z") });
  await page.goto("/");
  await registerAccount(page, uniqueUsername("dates"));
  await addGameWithStatus(page, TITLE, status);
  // Without the Status filter that adding the Game turned on.
  await page.goto("/");
  await showList(page);
  await expect(page.getByRole("button", { name: `Edit ${TITLE}` })).toBeVisible({ timeout: 15_000 });
}

test.describe("Started and Finished", () => {
  test("a Game added as Playing starts today, in the player's time zone", async ({ page }) => {
    await start(page, "playing");
    await openEdit(page);
    await expectDates(page, TODAY, "");
  });

  test("a Game added straight to Complete has no dates", async ({ page }) => {
    await start(page, "complete");
    await openEdit(page);
    await expectDates(page, "", "");
  });

  test("changing Status from the card sets the dates, and leaving Complete clears Finished", async ({ page }) => {
    await start(page, "backlog");
    await changeOnCard(page, "Playing");
    await changeOnCard(page, "Complete");
    await page.keyboard.press("Escape");
    // Before any reload: the card already has the dates the server set.
    await openEdit(page);
    await expectDates(page, TODAY, TODAY);
    await page.keyboard.press("Escape");

    await changeOnCard(page, "Dropped");
    await page.reload();
    await openEdit(page);
    await expectDates(page, TODAY, "");
  });

  test("a slow refresh from one change never replaces the values of a newer one", async ({ page }) => {
    await start(page, "backlog");
    // Each refresh reads the Collection at once, but its answer waits here.
    let answerFirst!: () => void;
    let answerRest!: () => void;
    const first = new Promise<void>((resolve) => (answerFirst = resolve));
    const rest = new Promise<void>((resolve) => (answerRest = resolve));
    let refreshes = 0;
    await page.route("**/api/games?*", async (route) => {
      const response = await route.fetch();
      // Counted once read, so the first one is sure to hold Playing and not the change after it.
      await (++refreshes === 1 ? first : rest);
      await route.fulfill({ response });
    });
    const complete = page.getByRole("button", { name: `Status: Complete. Change Status of ${TITLE}` });

    await changeOnCard(page, "Playing");
    await expect.poll(() => refreshes).toBe(1);
    await changeOnCard(page, "Complete");
    const refreshed = page.waitForResponse((res) => res.url().includes("/api/games?"));
    answerFirst();
    await (await refreshed).finished();
    // Time for a wrong value to be drawn; the card should not change, so there is nothing to wait for.
    await page.waitForTimeout(200);
    await expect(page.getByRole("dialog", { name: `Rating for ${TITLE}` })).toBeVisible();
    await expect(complete).toBeVisible();

    await page.keyboard.press("Escape");
    await expect.poll(() => refreshes).toBe(2);
    await expect(complete).toBeVisible();
    await openEdit(page);
    await expect(editDialog(page).getByRole("button", { name: "Complete", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expectDates(page, TODAY, TODAY);
    await page.keyboard.press("Escape");

    const last = page.waitForResponse((res) => res.url().includes("/api/games?"));
    answerRest();
    await (await last).finished();
    await page.waitForTimeout(200);
    await expect(complete).toBeVisible();
  });

  test("Undo puts the dates back exactly as they were", async ({ page }) => {
    await start(page, "complete");
    await openEdit(page);
    await started(page).fill("2025-12-24");
    await finished(page).fill("2026-01-02");
    await saveAndReload(page);

    await changeOnCard(page, "Playing");
    await Promise.all([waitForPatch(page), page.getByRole("button", { name: "Undo" }).click()]);
    await page.reload();
    await openEdit(page);
    await expectDates(page, "2025-12-24", "2026-01-02");
  });

  test("Undo empties a Started date the change had filled in", async ({ page }) => {
    await start(page, "backlog");
    await changeOnCard(page, "Playing");
    await Promise.all([waitForPatch(page), page.getByRole("button", { name: "Undo" }).click()]);
    await page.reload();
    await openEdit(page);
    await expectDates(page, "", "");
  });

  test("Edit Game fills the dates in as Status changes, and takes a mis-tap back", async ({ page }) => {
    await start(page, "backlog");
    await openEdit(page);
    await pickInEdit(page, "Playing");
    await expectDates(page, TODAY, "");
    await pickInEdit(page, "Complete");
    await expectDates(page, "", TODAY);

    // Back where it began: nothing to discard, so Escape just closes.
    await pickInEdit(page, "Backlog");
    await expectDates(page, "", "");
    await page.keyboard.press("Escape");
    await expect(editDialog(page)).toBeHidden();

    await openEdit(page);
    await pickInEdit(page, "Complete");
    await saveAndReload(page);
    await openEdit(page);
    await expectDates(page, "", TODAY);
  });

  test("Edit Game changes and clears both dates", async ({ page }) => {
    await start(page, "complete");
    await openEdit(page);
    await started(page).fill("2025-12-24");
    await finished(page).fill("2026-01-02");
    await saveAndReload(page);
    await openEdit(page);
    await expectDates(page, "2025-12-24", "2026-01-02");

    await started(page).fill("");
    await finished(page).fill("");
    await saveAndReload(page);
    await openEdit(page);
    await expectDates(page, "", "");
  });

  test("an unsaved date asks before it is discarded", async ({ page }) => {
    await start(page, "complete");
    await openEdit(page);
    await finished(page).fill("2026-01-02");
    await page.keyboard.press("Escape");
    await expect(editDialog(page).getByText("Discard changes?")).toBeVisible();
  });

  test("a Finished date before Started is refused, and the form stays open", async ({ page }) => {
    await start(page, "complete");
    await openEdit(page);
    await started(page).fill("2026-01-02");
    await finished(page).fill("2026-01-01");
    expect((await save(page)).status()).toBe(400);
    await expect(editDialog(page).getByRole("alert")).toHaveText("Finished can't be before Started");
    await expectDates(page, "2026-01-02", "2026-01-01");
  });

  test("a half-typed date is not saved as an empty one", async ({ page }) => {
    await start(page, "playing");
    await openEdit(page);
    await started(page).focus();
    await page.keyboard.press("Backspace");
    await editDialog(page).getByRole("button", { name: "Save Changes" }).click();
    await expect(editDialog(page).getByRole("alert")).toHaveText(
      "Started isn't a complete date. Finish it or clear it."
    );
    await expect(started(page)).toBeFocused();
  });

  test("a half-typed date asks before it is discarded", async ({ page }) => {
    await start(page, "backlog");
    await openEdit(page);
    await started(page).focus();
    await page.keyboard.type("0102");
    await page.keyboard.press("Escape");
    await expect(editDialog(page).getByText("Discard changes?")).toBeVisible();
  });

  test("a date cleared before a Status change is filled in by it, and one cleared after stays empty", async ({ page }) => {
    await start(page, "backlog");
    await openEdit(page);
    await started(page).fill("2024-01-01");
    await saveAndReload(page);
    await openEdit(page);

    await started(page).fill("");
    await pickInEdit(page, "Playing");
    await expectDates(page, TODAY, "");
    await pickInEdit(page, "Backlog");
    await expectDates(page, "", "");

    await finished(page).fill("2026-01-02");
    await finished(page).fill("");
    await pickInEdit(page, "Complete");
    await expectDates(page, "", TODAY);
    await finished(page).fill("");
    await saveAndReload(page);
    await openEdit(page);
    await expectDates(page, "", "");
  });

  test("the date fields fit on a phone", async ({ page }) => {
    await start(page, "playing");
    await openEdit(page);
    await page.setViewportSize({ width: 375, height: 740 });
    await finished(page).scrollIntoViewIfNeeded();
    for (const input of [started(page), finished(page)]) {
      const box = (await input.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(375);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  });
});
