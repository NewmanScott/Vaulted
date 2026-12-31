import { test, expect, type Page } from "@playwright/test";
import { addGameWithStatus, loginAccount, openUserMenu, registerAccount, seedGames, statusTab, uniqueUsername } from "./helpers";

const layout = (page: Page, label: "Grid" | "List") =>
  page.getByRole("group", { name: "Layout" }).getByRole("button", { name: label });
const pageSize = (page: Page, size: number) =>
  page.getByRole("group", { name: "Games per page" }).getByRole("button", { name: String(size), exact: true });

async function openViewMenu(page: Page) {
  const view = page.getByRole("button", { name: "View", exact: true });
  if ((await view.getAttribute("aria-expanded")) !== "true") await view.click();
}

async function choose(page: Page, label: "Grid" | "List", size: number) {
  await openViewMenu(page);
  await pageSize(page, size).click();
  await layout(page, label).click();
  await expectChosen(page, label, size);
}

async function expectChosen(page: Page, label: "Grid" | "List", size: number) {
  await openViewMenu(page);
  await expect(layout(page, label)).toHaveAttribute("aria-pressed", "true");
  await expect(pageSize(page, size)).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
}

/** The page size of every request for a page of Games from now on. */
function requestedSizes(page: Page) {
  const sizes: (string | null)[] = [];
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (url.pathname === "/api/games" && req.method() === "GET") sizes.push(url.searchParams.get("limit"));
  });
  return sizes;
}

test.describe("Saved layout and page size", () => {
  test("both survive a refresh and a new visit, from the first load", async ({ page, context }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("saved"));
    await seedGames(page, 13);
    await choose(page, "List", 50);

    const refreshed = requestedSizes(page);
    await page.reload();
    await expect(page.getByText("Showing 1–13 of 13 games")).toBeVisible();
    await expectChosen(page, "List", 50);
    expect(new Set(refreshed)).toEqual(new Set(["50"]));

    const visit = await context.newPage();
    const visited = requestedSizes(visit);
    await visit.goto("/");
    await expect(visit.getByText("Showing 1–13 of 13 games")).toBeVisible();
    await expectChosen(visit, "List", 50);
    expect(new Set(visited)).toEqual(new Set(["50"]));
  });

  test("both survive logging out and an expired session, while logging out still resets the rest", async ({ page }) => {
    const username = uniqueUsername("kept");
    await page.goto("/");
    await registerAccount(page, username);
    await choose(page, "List", 100);
    await statusTab(page, "Backlog").click();

    await openUserMenu(page, username);
    await page.getByRole("menuitem", { name: "Logout" }).click();
    await loginAccount(page, username);
    await expect(statusTab(page, "All Games")).toHaveAttribute("aria-pressed", "true");
    await expectChosen(page, "List", 100);

    // Stand in for an expired token: the server rejects it like any invalid one.
    await page.evaluate(() => localStorage.setItem("vaulted_token", "expired-token"));
    await statusTab(page, "Playing").click();
    await expect(page.getByText("Log in to see your collection")).toBeVisible();
    await loginAccount(page, username);
    await expectChosen(page, "List", 100);
  });

  test("a saved value no longer offered falls back to its default, and the other choice stays", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("vaulted_layout", "list");
      localStorage.setItem("vaulted_page_size", "48");
    });
    const sizes = requestedSizes(page);
    await page.goto("/");
    await registerAccount(page, uniqueUsername("fallback"));
    await expect(page.getByText("Your collection is empty.")).toBeVisible();

    await expectChosen(page, "List", 10);
    // The empty message shows before the first load begins, so wait for its request.
    await expect.poll(() => [...new Set(sizes)]).toEqual(["10"]);
  });

  test("with storage blocked, a player can log in, add a Game and change both choices until a reload", async ({ page }) => {
    const errors: Error[] = [];
    page.on("pageerror", (error) => errors.push(error));
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("Storage is blocked", "SecurityError");
        },
      });
    });
    const username = uniqueUsername("blocked");
    await page.goto("/");
    await registerAccount(page, username);
    await addGameWithStatus(page, "Backlog Game", "playing");
    await choose(page, "List", 50);
    await expect(page.getByRole("heading", { name: "Backlog Game", level: 3 })).toBeVisible();

    await openUserMenu(page, username);
    await page.getByRole("menuitem", { name: "Logout" }).click();
    await loginAccount(page, username);
    await expectChosen(page, "List", 50);

    await page.reload();
    await expect(page.getByText("Log in to see your collection")).toBeVisible();
    await loginAccount(page, username);
    await expectChosen(page, "Grid", 10);
    expect(errors).toEqual([]);
  });
});
