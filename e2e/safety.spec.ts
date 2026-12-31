import { test, expect, type Page } from "@playwright/test";
import {
  addGameWithStatus,
  openAddGameModal,
  registerAccount,
  retrieveGameFromSearch,
  showList,
  uniqueUsername,
} from "./helpers";

const TITLE = "Playwright Test Game";

function card(page: Page, title = TITLE) {
  return page.getByRole("heading", { name: title, level: 3 });
}

function editDialog(page: Page, title = TITLE) {
  return page.getByRole("dialog").filter({
    has: page.getByRole("heading", { name: title, exact: true, level: 2 }),
  });
}

async function removeFromCard(page: Page, title = TITLE) {
  await page.getByRole("button", { name: `Remove ${title}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click();
}

const OTHER = "Stats Playing Game";

test.describe("Removing one of several Games", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("safe"));
    await openAddGameModal(page);
    await retrieveGameFromSearch(page, "Playwright", TITLE);
    await openAddGameModal(page);
    await retrieveGameFromSearch(page, "Stats Playing", OTHER);
    await expect(card(page, OTHER)).toBeVisible();
  });

  test("moves focus to the next card after a keyboard Remove", async ({ page }) => {
    await page.getByRole("button", { name: `Remove ${OTHER}` }).focus();
    await page.keyboard.press("Enter");
    await page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).focus();
    await page.keyboard.press("Enter");

    await expect(card(page, OTHER)).toBeHidden();
    await expect(page.getByRole("link", { name: TITLE, exact: true })).toBeFocused();
  });

  test("a failed delete waits behind another Game's Undo instead of ending it", async ({ page }) => {
    await page.route("**/api/games/**", (route) =>
      route.request().method() === "DELETE"
        ? route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Delete failed." }) })
        : route.continue()
    );
    const failed = page.waitForResponse((res) => res.request().method() === "DELETE");

    await removeFromCard(page, TITLE);
    await removeFromCard(page, OTHER);
    await failed;

    const toast = page.getByRole("status");
    await expect(toast.getByText(`Removed ${OTHER}.`)).toBeVisible();
    await expect(toast.getByText("Delete failed.")).toBeHidden();

    await toast.getByText(`Removed ${OTHER}.`).locator("..").getByRole("button", { name: "Undo", exact: true }).click();
    await expect(toast.getByText("Delete failed.")).toBeVisible();
    await expect(card(page, OTHER)).toBeVisible();
    await expect(card(page, TITLE)).toBeVisible();
  });

  test("keeps the cards on screen while the Collection refreshes", async ({ page }) => {
    // Holds each Collection load long enough to see what the grid shows meanwhile.
    await page.route(
      (url) => url.pathname === "/api/games",
      async (route) => {
        if (route.request().method() === "GET") await new Promise((resolve) => setTimeout(resolve, 1500));
        await route.continue();
      }
    );
    await showList(page);
    await page.getByRole("button", { name: `Edit ${TITLE}` }).click();
    await editDialog(page).getByRole("button", { name: "Save Changes" }).click();
    await expect(page.getByText(`Saved ${TITLE}.`)).toBeVisible();
    await page.waitForTimeout(300);
    // Read once, mid-load: an auto-retrying assertion would just wait for the spinner to go.
    expect(await page.getByText("Loading your games").count()).toBe(0);
    expect(await card(page, OTHER).isVisible()).toBe(true);
  });
});

test.describe("Removing a Game", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("safe"));
    await openAddGameModal(page);
    await retrieveGameFromSearch(page, "Playwright", TITLE);
  });

  test("Undo brings the Game back without deleting it", async ({ page }) => {
    const deletes: string[] = [];
    page.on("request", (req) => {
      if (req.method() === "DELETE") deletes.push(req.url());
    });

    await removeFromCard(page);
    await expect(card(page)).toBeHidden();
    await expect(page.getByText(`Removed ${TITLE}.`)).toBeVisible();

    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(card(page)).toBeVisible();
    await expect(page.getByText(`Removed ${TITLE}.`)).toBeHidden();

    await page.reload();
    await expect(card(page)).toBeVisible({ timeout: 10_000 });
    expect(deletes).toEqual([]);
  });

  test("deletes the Game once the Undo window closes", async ({ page }) => {
    const deleted = page.waitForResponse(
      (res) => res.request().method() === "DELETE" && res.url().includes("/api/games/"),
      { timeout: 15_000 }
    );
    await removeFromCard(page);
    expect((await deleted).ok()).toBeTruthy();

    await page.reload();
    await expect(page.getByRole("button", { name: "Add Game", exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(card(page)).toBeHidden();
  });

  test("puts Cancel above Remove on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: `Remove ${TITLE}` }).click();
    const dialog = page.getByRole("dialog");
    const cancel = await dialog.getByRole("button", { name: "Cancel" }).boundingBox();
    const remove = await dialog.getByRole("button", { name: "Remove", exact: true }).boundingBox();
    expect(cancel!.y).toBeLessThan(remove!.y);
  });
});

test.describe("Confirmations", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("toast"));
  });

  test("names the filter an added Game moved the view to, with a way back", async ({ page }) => {
    await addGameWithStatus(page, "Backlog Game", "backlog");
    await expect(page.getByText("Added Backlog Game. Showing Backlog.")).toBeVisible();

    const toast = page.getByRole("status").filter({ hasText: "Added Backlog Game. Showing Backlog." });
    await toast.getByRole("button", { name: "All Games" }).click();
    await expect(page.getByLabel("Filter by status").getByRole("button", { name: "All Games" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect(page.getByText("Added Backlog Game. Showing Backlog.")).toBeHidden();
    await expect(card(page, "Backlog Game")).toBeVisible();
  });

  test("confirms a save", async ({ page }) => {
    await openAddGameModal(page);
    await retrieveGameFromSearch(page, "Playwright", TITLE);
    await showList(page);
    await page.getByRole("button", { name: `Edit ${TITLE}` }).click();
    await editDialog(page).locator("textarea").fill("Great");
    await editDialog(page).getByRole("button", { name: "Save Changes" }).click();
    await expect(page.getByText(`Saved ${TITLE}.`)).toBeVisible();
  });
});

test.describe("Leaving Edit Game", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("edit"));
    await openAddGameModal(page);
    await retrieveGameFromSearch(page, "Playwright", TITLE);
    await showList(page);
    await page.getByRole("button", { name: `Edit ${TITLE}` }).click();
    await expect(editDialog(page)).toBeVisible();
  });

  test("closes at once when nothing changed", async ({ page }) => {
    await page.keyboard.press("Escape");
    await expect(editDialog(page)).toBeHidden();
  });

  test("asks before discarding changes, from every way out", async ({ page }) => {
    const dialog = editDialog(page);
    const notes = dialog.locator("textarea");
    await notes.fill("Half-written thought");

    // Escape asks, and Keep editing puts focus back where it was, with the text intact.
    await page.keyboard.press("Escape");
    await expect(dialog.getByText("Discard changes?")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Keep editing" })).toBeFocused();
    await dialog.getByRole("button", { name: "Keep editing" }).click();
    await expect(dialog.getByText("Discard changes?")).toBeHidden();
    await expect(notes).toBeFocused();
    await expect(notes).toHaveValue("Half-written thought");

    // The close button asks too; a second Escape means never mind.
    await dialog.getByRole("button", { name: "Close" }).last().click();
    await expect(dialog.getByText("Discard changes?")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog.getByText("Discard changes?")).toBeHidden();

    // Cancel, then Discard, closes and drops the edit.
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await dialog.getByRole("button", { name: "Discard" }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole("button", { name: `Edit ${TITLE}` }).click();
    await expect(editDialog(page).locator("textarea")).toHaveValue("");
  });
});
