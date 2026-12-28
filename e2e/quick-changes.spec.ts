import { test, expect, type Page } from "@playwright/test";
import { addGameWithStatus, editGame, registerAccount, uniqueUsername, waitForPatch } from "./helpers";

const TITLE = "Stats Playing Game";

function card(page: Page, title = TITLE) {
  return page.locator("[data-game-id]").filter({ has: page.getByRole("heading", { name: title, level: 3 }) });
}

function statusTrigger(page: Page, title = TITLE) {
  return page.getByRole("button", { name: new RegExp(`^Status: .+\\. Change Status of ${title}$`) });
}

function ratingTrigger(page: Page, title = TITLE) {
  return page.getByRole("button", { name: new RegExp(`^Rating: .+\\. Change Rating of ${title}$`) });
}

async function pickStatus(page: Page, status: string) {
  await statusTrigger(page).click();
  await page.getByRole("menu").getByRole("menuitemradio", { name: status, exact: true }).click();
}

/** Picks a Status tab and waits for its list to load, so no reload swaps the cards mid-test. */
async function showStatus(page: Page, label: string, status: string) {
  await Promise.all([
    page.waitForResponse((res) => res.url().includes("/api/games?") && res.url().includes(`status=${status}&`)),
    page.getByRole("group", { name: "Filter by status" }).getByRole("button", { name: label, exact: true }).click(),
  ]);
  await expect(page.getByText("Loading your games")).toHaveCount(0);
}

test.describe("Quick changes from the card", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("quick"));
    await addGameWithStatus(page, TITLE, "playing");
    await showStatus(page, "All Games", "all");
    await expect(card(page)).toBeVisible({ timeout: 15_000 });
  });

  test("changes Status in two taps, and Undo puts it back", async ({ page }) => {
    await expect(statusTrigger(page)).toHaveAccessibleName(`Status: Playing. Change Status of ${TITLE}`);
    await statusTrigger(page).click();
    const menu = page.getByRole("menu", { name: `Status of ${TITLE}` });
    await expect(menu.getByRole("menuitemradio", { name: "Playing" })).toBeFocused();

    const [response] = await Promise.all([waitForPatch(page), menu.getByRole("menuitemradio", { name: "Backlog" }).click()]);
    expect(response.ok()).toBeTruthy();
    await expect(menu).toBeHidden();
    await expect(statusTrigger(page)).toBeFocused();
    await expect(page.getByText(`Marked ${TITLE} Backlog.`)).toBeVisible();
    await expect(statusTrigger(page)).toHaveAccessibleName(`Status: Backlog. Change Status of ${TITLE}`);

    await Promise.all([waitForPatch(page), page.getByRole("button", { name: "Undo" }).click()]);
    await expect(statusTrigger(page)).toHaveAccessibleName(`Status: Playing. Change Status of ${TITLE}`);
  });

  test("changes Rating in two taps", async ({ page }) => {
    await ratingTrigger(page).click();
    const popover = page.getByRole("dialog", { name: `Rating for ${TITLE}` });
    await Promise.all([waitForPatch(page), popover.getByRole("radio", { name: "Rating 7 of 10" }).click()]);
    await expect(popover).toBeHidden();
    await expect(page.getByText(`Rated ${TITLE} 7.`)).toBeVisible();
    await expect(ratingTrigger(page)).toHaveAccessibleName(`Rating: 7 of 10. Change Rating of ${TITLE}`);
  });

  test("arrow keys move through the Rating cells without saving", async ({ page }) => {
    let patches = 0;
    page.on("request", (req) => {
      if (req.method() === "PATCH") patches++;
    });
    await ratingTrigger(page).click();
    const popover = page.getByRole("dialog", { name: `Rating for ${TITLE}` });
    await expect(popover.getByRole("radio", { name: "Not rated" })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(popover.getByRole("radio", { name: "Rating 1 of 10" })).toBeFocused();
    expect(patches).toBe(0);

    await Promise.all([waitForPatch(page), page.keyboard.press("Enter")]);
    await expect(ratingTrigger(page)).toHaveAccessibleName(`Rating: 1 of 10. Change Rating of ${TITLE}`);
    await expect(ratingTrigger(page)).toBeFocused();
  });

  test("marking an unrated Game Complete asks for its Rating next", async ({ page }) => {
    await statusTrigger(page).click();
    await Promise.all([
      waitForPatch(page),
      page.getByRole("menu").getByRole("menuitemradio", { name: "Complete" }).click(),
    ]);
    const popover = page.getByRole("dialog", { name: `Rating for ${TITLE}` });
    await expect(popover).toBeVisible();
    await expect(popover.getByRole("radio", { name: "Not rated" })).toBeFocused();

    await Promise.all([waitForPatch(page), popover.getByRole("radio", { name: "Rating 8 of 10" }).click()]);
    const toast = page.getByRole("status").locator("div").filter({ hasText: `Marked ${TITLE} Complete and rated it 8.` });
    await expect(toast).toBeVisible();

    // One Undo takes back both.
    await Promise.all([waitForPatch(page), toast.getByRole("button", { name: "Undo" }).click()]);
    await expect(statusTrigger(page)).toHaveAccessibleName(`Status: Playing. Change Status of ${TITLE}`);
    await expect(ratingTrigger(page)).toHaveAccessibleName(`Rating: Not rated. Change Rating of ${TITLE}`);
  });

  test("a Game leaves a filtered view, but not while its Rating is being asked", async ({ page }) => {
    await showStatus(page, "Playing", "playing");
    await expect(card(page)).toBeVisible();

    await statusTrigger(page).click();
    await page.getByRole("menu").getByRole("menuitemradio", { name: "Complete" }).click();
    const popover = page.getByRole("dialog", { name: `Rating for ${TITLE}` });
    await expect(popover).toBeVisible();
    await expect(page.getByText(`Marked ${TITLE} Complete.`)).toBeVisible();
    await expect(card(page)).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(card(page)).toBeHidden({ timeout: 10_000 });
    await expect(page.getByText("Nothing marked Playing yet.")).toBeVisible();
  });

  test("a change that fails leaves a newer one, still saving, on the card", async ({ page }) => {
    let failFirst!: () => void;
    let saveSecond!: () => void;
    const first = new Promise<void>((resolve) => (failFirst = resolve));
    const second = new Promise<void>((resolve) => (saveSecond = resolve));
    let patches = 0;
    await page.route("**/api/games/*", async (route) => {
      if (route.request().method() !== "PATCH") return route.fallback();
      if (patches++ === 0) {
        await first;
        await route.fulfill({ status: 500, json: { error: "The first change failed." } });
      } else {
        await second;
        await route.continue();
      }
    });

    await pickStatus(page, "Backlog");
    await expect.poll(() => patches).toBe(1);
    await pickStatus(page, "Dropped");
    await expect.poll(() => patches).toBe(2);

    failFirst();
    await expect(page.getByText("The first change failed.")).toBeVisible();
    await expect(statusTrigger(page)).toHaveAccessibleName(`Status: Dropped. Change Status of ${TITLE}`);

    saveSecond();
    await expect(page.getByText(`Marked ${TITLE} Dropped.`)).toBeVisible();
    await expect(statusTrigger(page)).toHaveAccessibleName(`Status: Dropped. Change Status of ${TITLE}`);
  });

  test("when the latest change fails, the card goes back to what was saved", async ({ page }) => {
    await Promise.all([waitForPatch(page), pickStatus(page, "Backlog")]);
    await page.route("**/api/games/*", (route) =>
      route.request().method() === "PATCH"
        ? route.fulfill({ status: 500, json: { error: "The latest change failed." } })
        : route.fallback()
    );

    await pickStatus(page, "Dropped");
    await expect(page.getByText("The latest change failed.")).toBeVisible();
    await expect(statusTrigger(page)).toHaveAccessibleName(`Status: Backlog. Change Status of ${TITLE}`);
  });

  test("a card that leaves mid follow-up doesn't hide a later edit", async ({ page }) => {
    await showStatus(page, "Playing", "playing");
    let answer!: () => void;
    const answered = new Promise<void>((resolve) => (answer = resolve));
    let refreshes = 0;
    await page.route("**/api/games?*", async (route) => {
      const response = await route.fetch();
      if (++refreshes === 1) await answered;
      await route.fulfill({ response });
    });

    await pickStatus(page, "Backlog");
    await expect.poll(() => refreshes).toBe(1);
    await Promise.all([waitForPatch(page), pickStatus(page, "Complete")]);
    answer();
    await expect(card(page)).toBeHidden();

    await showStatus(page, "All Games", "all");
    await editGame(page, TITLE, { status: "dropped" });
    await expect(statusTrigger(page)).toHaveAccessibleName(`Status: Dropped. Change Status of ${TITLE}`);
  });

  test("closing the Rating follow-up before Complete has saved keeps the card on Complete", async ({ page }) => {
    let save!: () => void;
    const saved = new Promise<void>((resolve) => (save = resolve));
    await page.route("**/api/games/*", async (route) => {
      if (route.request().method() === "PATCH") await saved;
      await route.fallback();
    });

    await pickStatus(page, "Complete");
    await expect(page.getByRole("dialog", { name: `Rating for ${TITLE}` })).toBeVisible();
    await page.keyboard.press("Escape");
    // Time for a wrong value to be drawn; the card should not change, so there is nothing to wait for.
    await page.waitForTimeout(500);
    await expect(statusTrigger(page)).toHaveAccessibleName(`Status: Complete. Change Status of ${TITLE}`);

    const refreshed = page.waitForResponse((res) => res.url().includes("/api/games?"));
    save();
    await (await refreshed).finished();
    await expect(page.getByText(`Marked ${TITLE} Complete.`)).toBeVisible();
    await expect(statusTrigger(page)).toHaveAccessibleName(`Status: Complete. Change Status of ${TITLE}`);
  });

  test("the list view shows year · Status and both controls", async ({ page }) => {
    await page.getByRole("button", { name: "View", exact: true }).click();
    await page.getByRole("group", { name: "Layout" }).getByRole("button", { name: "List" }).click();
    await page.keyboard.press("Escape");

    await expect(card(page)).toContainText("2024·Playing");
    await statusTrigger(page).click();
    await Promise.all([waitForPatch(page), page.getByRole("menu").getByRole("menuitemradio", { name: "Dropped" }).click()]);
    await expect(statusTrigger(page)).toHaveAccessibleName(`Status: Dropped. Change Status of ${TITLE}`);
    await expect(ratingTrigger(page)).toBeVisible();
  });

  test("every new control has a 44px target on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 740 });
    for (const trigger of [statusTrigger(page), ratingTrigger(page)]) {
      const size = await trigger.evaluate((el) => {
        const after = getComputedStyle(el, "::after");
        return { w: parseFloat(after.width), h: parseFloat(after.height) };
      });
      expect(size.w).toBeGreaterThanOrEqual(44);
      expect(size.h).toBeGreaterThanOrEqual(44);
    }

    await ratingTrigger(page).click();
    const box = await page.getByRole("dialog", { name: `Rating for ${TITLE}` }).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(375);
    const cell = await page.getByRole("radio", { name: "Rating 5 of 10" }).boundingBox();
    expect(cell!.height).toBeGreaterThanOrEqual(44);
    expect(cell!.width).toBeGreaterThanOrEqual(44);
  });
});
