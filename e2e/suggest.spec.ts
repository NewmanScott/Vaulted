import { test, expect, type Page } from "@playwright/test";
import type { Game } from "../src/types";
import { registerAccount, uniqueUsername, waitForPatch } from "./helpers";

const dialog = (page: Page) => page.getByRole("dialog", { name: "Suggest a Game" });
const suggested = (page: Page) => dialog(page).getByRole("heading", { level: 3 });
const button = (page: Page, name: string) => dialog(page).getByRole("button", { name, exact: true });
const toast = (page: Page, text: string) => page.getByRole("status").locator("div").filter({ hasText: text });

/** Calls the API as the signed-in player: the Catalog fixtures are too few to fill a second page. */
function api<T>(page: Page, method: string, path: string, body?: unknown): Promise<T> {
  return page.evaluate(
    async ([method, path, body]) => {
      const res = await fetch(path as string, {
        method: method as string,
        headers: { Authorization: `Bearer ${localStorage.getItem("vaulted_token")}`, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) throw new Error(`${method} ${path} answered ${res.status}`);
      return res.json();
    },
    [method, path, body] as const
  );
}

/** Signs up, adds these Games to the Backlog, earliest first, and turns the Backlog filter on. */
async function openBacklog(page: Page, titles: string[]) {
  await page.goto("/");
  await registerAccount(page, uniqueUsername("suggest"));
  for (const [i, title] of titles.entries()) {
    await api(page, "POST", "/api/games", { igdbId: i + 1, title, releaseYear: 2020, status: "backlog" });
  }
  await Promise.all([
    page.waitForResponse((res) => res.url().includes("status=backlog&")),
    page.getByRole("group", { name: "Filter by status" }).getByRole("button", { name: "Backlog", exact: true }).click(),
  ]);
  await expect(page.getByText("Loading your games")).toHaveCount(0);
}

const openSuggestion = (page: Page) => page.getByRole("button", { name: "Suggest a Game" }).click();

async function storedGame(page: Page, title: string) {
  const { games } = await api<{ games: Game[] }>(page, "GET", `/api/games?search=${encodeURIComponent(title)}`);
  const { status, startedOn, finishedOn } = games[0];
  return { status, startedOn, finishedOn };
}

test.describe("Suggest a Game", () => {
  test("goes through the whole Backlog in both modes, whatever the search", async ({ page }) => {
    const titles = Array.from({ length: 14 }, (_, i) => `Waiting ${String(i + 1).padStart(2, "0")}`);
    await openBacklog(page, titles);
    await Promise.all([
      page.waitForResponse((res) => res.url().includes("search=nothing")),
      page.locator("input[data-collection-search]:visible").fill("nothing"),
    ]);

    await openSuggestion(page);
    await expect(button(page, "Random")).toHaveAttribute("aria-pressed", "true");
    await expect(suggested(page)).toHaveText(/^Waiting \d\d$/);
    for (let i = 0; i < 5; i++) {
      const before = await suggested(page).innerText();
      await button(page, "Another").click();
      await expect(suggested(page)).not.toHaveText(before);
    }

    await button(page, "Waiting longest").click();
    await expect(button(page, "Waiting longest")).toHaveAttribute("aria-pressed", "true");
    for (const title of [...titles, titles[0]]) {
      await expect(suggested(page)).toHaveText(title);
      await expect(dialog(page).getByRole("status")).toContainText(`Suggested: ${title}, 2020. Added `);
      await button(page, "Another").click();
    }
  });

  test("Another waits for a mode switch, so it can't bring back the Game just shown", async ({ page }) => {
    await openBacklog(page, ["First", "Second"]);
    await openSuggestion(page);
    await expect(suggested(page)).toBeVisible();
    if ((await suggested(page).innerText()) !== "First") await button(page, "Another").click();
    await expect(suggested(page)).toHaveText("First");

    let answer!: () => void;
    const held = new Promise<void>((resolve) => (answer = resolve));
    let requests = 0;
    await page.route("**/api/games/suggestion?**", async (route) => {
      requests++;
      await held;
      await route.continue();
    });
    await button(page, "Waiting longest").click();
    await button(page, "Another").press("Enter");
    answer();
    await expect(dialog(page).locator("[aria-busy=true]")).toHaveCount(0);
    expect(requests).toBe(1);
    await button(page, "Another").click();
    await expect(suggested(page)).toHaveText("Second");
  });

  test("starts a Game by keyboard, and Undo restores its Status and dates", async ({ page }) => {
    await openBacklog(page, ["First", "Second"]);
    const before = await storedGame(page, "First");
    expect(before).toEqual({ status: "backlog", startedOn: null, finishedOn: null });

    await page.getByRole("button", { name: "Suggest a Game" }).focus();
    await page.keyboard.press("Enter");
    await button(page, "Waiting longest").focus();
    await page.keyboard.press("Enter");
    await expect(button(page, "Waiting longest")).toHaveAttribute("aria-pressed", "true");
    await expect(suggested(page)).toHaveText("First");
    await button(page, "Start playing").focus();
    await Promise.all([waitForPatch(page), page.keyboard.press("Enter")]);

    await expect(dialog(page)).toBeHidden();
    await expect(page.getByRole("button", { name: "Suggest a Game" })).toBeFocused();
    await expect(toast(page, "Marked First Playing.")).toBeVisible();
    await expect(page.locator("main").getByRole("link", { name: "First", exact: true })).toBeHidden();
    const started = await storedGame(page, "First");
    expect(started.status).toBe("playing");
    expect(started.startedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    await Promise.all([
      waitForPatch(page),
      toast(page, "Marked First Playing.").getByRole("button", { name: "Undo" }).click(),
    ]);
    await expect(page.locator("main").getByRole("link", { name: "First", exact: true })).toBeVisible();
    expect(await storedGame(page, "First")).toEqual(before);
  });

  test("leaves out a Game in its Undo window, and offers no other when one is left", async ({ page }) => {
    await openBacklog(page, ["Removed", "Kept"]);
    await page.getByRole("button", { name: "Remove Removed" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click();
    // Keeps the pointer on the toast, so its Undo window stays open.
    await toast(page, "Removed Removed.").last().hover();

    await page.getByRole("button", { name: "Suggest a Game" }).focus();
    await page.keyboard.press("Enter");
    await expect(suggested(page)).toHaveText("Kept");
    await expect(button(page, "Another")).toHaveCount(0);
    await button(page, "Waiting longest").press("Enter");
    await expect(button(page, "Waiting longest")).toHaveAttribute("aria-pressed", "true");
    await expect(dialog(page).locator("[aria-busy=true]")).toHaveCount(0);
    await expect(suggested(page)).toHaveText("Kept");
    expect((await storedGame(page, "Removed")).status).toBe("backlog");
  });

  test("an empty Backlog says so and offers Add Game", async ({ page }) => {
    await openBacklog(page, []);
    await openSuggestion(page);
    await expect(dialog(page).getByText("Your Backlog is empty", { exact: true })).toBeVisible();
    await expect(button(page, "Start playing")).toHaveCount(0);
    await button(page, "Add Game").click();
    await expect(dialog(page)).toBeHidden();
    await expect(page.getByRole("dialog", { name: "Add Game" })).toBeVisible();
  });

  test("keeps the Game on screen when another can't be loaded, and says when one can't be started", async ({ page }) => {
    await openBacklog(page, ["First", "Second"]);
    let down = true;
    await page.route("**/api/games/**", (route) =>
      down ? route.fulfill({ status: 500, json: { error: "The server is down." } }) : route.continue()
    );

    await openSuggestion(page);
    await expect(dialog(page).getByRole("alert")).toHaveText("The server is down.");
    down = false;
    await button(page, "Try again").press("Enter");
    await expect(suggested(page)).toBeVisible();
    await expect(dialog(page).getByRole("alert")).toHaveCount(0);

    const title = await suggested(page).innerText();
    down = true;
    await button(page, "Another").click();
    await expect(dialog(page).getByRole("alert")).toHaveText("The server is down.");
    await expect(suggested(page)).toHaveText(title);

    await button(page, "Start playing").click();
    await expect(dialog(page)).toBeHidden();
    await expect(toast(page, "The server is down.").last()).toBeVisible();
    await expect(page.locator("main").getByRole("link", { name: title, exact: true })).toBeVisible();
    expect(await storedGame(page, title)).toEqual({ status: "backlog", startedOn: null, finishedOn: null });
  });

  test("fits a 375px screen, even with a long title", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await openBacklog(page, ["The Extraordinarily Long Adventure of Llanfairpwllgwyngyllgogerychwyrndrobwll", "Second"]);
    await openSuggestion(page);
    await button(page, "Waiting longest").click();
    await expect(suggested(page)).toHaveText(/^The Extra/);
    const outside = await dialog(page).evaluate((panel) =>
      [panel, ...panel.querySelectorAll(":not(.sr-only)")].filter((el) => {
        const { left, right } = el.getBoundingClientRect();
        return left < 0 || right > 375;
      }).length
    );
    expect(outside).toBe(0);
    await button(page, "Start playing").click({ trial: true });
    await button(page, "Another").click({ trial: true });
  });
});
