import { test, expect, type Page } from "@playwright/test";
import {
  addGameWithStatus,
  loginAccount,
  openUserMenu,
  registerAccount,
  seedGames,
  statusTab,
  uniqueUsername,
} from "./helpers";

const search = (page: Page) => page.locator("input[data-collection-search]:visible");
const sort = (page: Page) => page.getByRole("combobox", { name: "Sort collection" });
const platform = (page: Page) => page.getByRole("combobox", { name: "Filter by Platform" });
const pageButton = (page: Page, n: number) =>
  page.getByRole("navigation", { name: "Pagination" }).getByRole("button", { name: `Page ${n}`, exact: true });
const titles = (page: Page) => page.locator("main").getByRole("heading", { level: 3 });
const historyLength = (page: Page) => page.evaluate(() => history.length);

async function expectQuery(page: Page, query: string) {
  await expect.poll(() => new URL(page.url()).search).toBe(query);
}

/** The queries of every request for a page of Games from now on. */
function listRequests(page: Page) {
  const queries: URLSearchParams[] = [];
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (url.pathname === "/api/games" && req.method() === "GET") queries.push(url.searchParams);
  });
  return queries;
}

/** Waits for a page of Games asked for with `part` in its query. */
function listAnswer(page: Page, part: string) {
  return page.waitForResponse((res) => {
    const url = new URL(res.url());
    return url.pathname === "/api/games" && res.request().method() === "GET" && url.search.includes(part);
  });
}

test.describe("The Collection view in the URL", () => {
  let username: string;

  test.beforeEach(async ({ page }) => {
    username = uniqueUsername("url");
    await page.goto("/");
    await registerAccount(page, username);
  });

  test("refreshing restores the view, and the first load asks for exactly it", async ({ page }) => {
    await seedGames(page, 13);
    await expectQuery(page, "");
    await search(page).fill("game");
    await statusTab(page, "Playing").click();
    await sort(page).selectOption({ label: "A–Z" });
    await pageButton(page, 2).click();
    await expect(titles(page)).toHaveText(["Game 13"]);
    await expectQuery(page, "?search=game&status=playing&sort=title-asc&page=2");

    const requests = listRequests(page);
    await page.reload();
    await expect(titles(page)).toHaveText(["Game 13"]);
    await expect(search(page)).toHaveValue("game");
    await expect(statusTab(page, "Playing")).toHaveAttribute("aria-pressed", "true");
    await expect(sort(page)).toHaveValue("title-asc");
    await expect(pageButton(page, 2)).toHaveAttribute("aria-current", "page");
    expect(requests.map((query) => Object.fromEntries(query))).toEqual([
      { search: "game", status: "playing", sort: "title", order: "asc", page: "2", limit: "12" },
    ]);
  });

  test("Back and Forward move through the changes, with one entry for a typed word", async ({ page }) => {
    await seedGames(page, 13);
    await page.reload();
    const before = await historyLength(page);

    await pageButton(page, 2).click();
    await expect(titles(page)).toHaveText(["Game 01"]);
    await search(page).pressSequentially("game 1", { delay: 30 });
    await expect(titles(page)).toHaveText(["Game 13", "Game 12", "Game 11", "Game 10"]);
    await statusTab(page, "Backlog").click();
    await expectQuery(page, "?search=game+1&status=backlog");
    expect(await historyLength(page)).toBe(before + 3);

    // Straight away, so the empty Backlog's answer arrives after leaving it.
    await page.goBack();
    await expectQuery(page, "?search=game+1");
    await expect(statusTab(page, "All Games")).toHaveAttribute("aria-pressed", "true");
    await page.goBack();
    await expect(search(page)).toHaveValue("");
    await expect(titles(page)).toHaveText(["Game 01"]);
    await expectQuery(page, "?page=2");
    await page.goBack();
    await expect(pageButton(page, 1)).toHaveAttribute("aria-current", "page");
    await expectQuery(page, "");

    await page.goForward();
    await page.goForward();
    await expect(search(page)).toHaveValue("game 1");
    await expect(titles(page)).toHaveText(["Game 13", "Game 12", "Game 11", "Game 10"]);
    expect(await historyLength(page)).toBe(before + 3);
  });

  test("a late answer for the view just left doesn't change the page Back returned to", async ({ page }) => {
    await seedGames(page, 13);
    await page.goto("/?page=2");
    await expect(titles(page)).toHaveText(["Game 01"]);

    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    await page.route(
      (url) => url.pathname === "/api/games" && url.searchParams.get("status") === "dropped",
      async (route) => {
        await held;
        await route.continue();
      }
    );
    const asked = page.waitForRequest((req) => req.url().includes("status=dropped"));
    await statusTab(page, "Dropped").click();
    await asked;
    // Within one tick of each other, so the answer lands before the page's own load begins.
    const answered = page.waitForResponse((res) => res.url().includes("status=dropped"));
    await page.evaluate(() => history.back());
    answer();
    await answered;

    await expect(titles(page)).toHaveText(["Game 01"]);
    await expectQuery(page, "?page=2");
  });

  test("adding a Game that changes the filter is one entry", async ({ page }) => {
    await statusTab(page, "Complete").click();
    await addGameWithStatus(page, "Playwright Test Game", "backlog");
    await expect(titles(page)).toHaveText(["Playwright Test Game"]);
    await expectQuery(page, "?status=backlog");

    await page.goBack();
    await expectQuery(page, "?status=complete");
  });

  test("a recommended Game added late, after the search changed, still shows the Games", async ({ page }) => {
    await addGameWithStatus(page, "Vault Bottom Pick", "backlog");
    await expectQuery(page, "?status=backlog");

    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    await page.route("**/api/games", async (route) => {
      if (route.request().method() === "POST") await held;
      await route.continue();
    });
    await page.getByRole("button", { name: "Recommend a Game" }).click();
    await page.getByRole("dialog").getByRole("button", { name: /^Add to Backlog/ }).first().click();
    await page.keyboard.press("Escape");
    await Promise.all([listAnswer(page, "search=vault"), search(page).fill("vault")]);
    await expect(titles(page)).toHaveText(["Vault Bottom Pick"]);

    const loaded = listAnswer(page, "status=backlog");
    answer();
    await loaded;
    await expect(titles(page)).toHaveText(["Vault Bottom Pick"]);
    await expectQuery(page, "?search=vault&status=backlog");
  });

  test("a Platform filter survives a refresh with its name, and an unknown one is dropped", async ({ page }) => {
    await addGameWithStatus(page, "Stats Refresh Game", "playing");
    await platform(page).selectOption("Nintendo Switch");
    await expectQuery(page, "?status=playing&platform=130");

    await page.reload();
    await expect(platform(page).locator("option:checked")).toHaveText("Nintendo Switch");
    await expect(titles(page)).toHaveText(["Stats Refresh Game"]);

    await page.goto("/?platform=999999");
    await expectQuery(page, "");
    await expect(platform(page).locator("option:checked")).toHaveText("Any Platform");
    await expect(titles(page)).toHaveText(["Stats Refresh Game"]);
  });

  test("bad values fall back one by one, and a page past the end shows the last one", async ({ page }) => {
    await seedGames(page, 13);
    await page.goto("/?status=finished&sort=title-desc&search=game&page=2");
    await expect(titles(page)).toHaveText(["Game 01"]);
    await expectQuery(page, "?search=game&page=2");

    for (const past of ["99", String(Number.MAX_SAFE_INTEGER)]) {
      await page.goto(`/?sort=title-asc&page=${past}`);
      const before = await historyLength(page);
      await expect(titles(page)).toHaveText(["Game 13"]);
      await expectQuery(page, "?sort=title-asc&page=2");
      expect(await historyLength(page)).toBe(before);
    }
  });

  test("removing the last page's only Game shows the page before it", async ({ page }) => {
    await seedGames(page, 13);
    await page.goto("/?page=2");
    await page.getByRole("button", { name: "Delete Game 01" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click();

    await expect(titles(page)).toHaveCount(12);
    await expectQuery(page, "");

    // The server still counts the Game, so page 2 is offered until the Undo window closes.
    await Promise.all([listAnswer(page, "page=2"), pageButton(page, 2).click()]);
    await expectQuery(page, "");
    await expect(titles(page)).toHaveCount(12);
    // Still so once the Undo window closes and the Game is deleted.
    await expect(page.getByText("Showing 1–12 of 12 games")).toBeVisible({ timeout: 15_000 });
    await expect(titles(page)).toHaveCount(12);
  });

  test("logging out clears the view, and Back while logged out shows no Games", async ({ page }) => {
    await seedGames(page, 1);
    await statusTab(page, "Playing").click();
    await sort(page).selectOption({ label: "A–Z" });
    await expect(titles(page)).toHaveText(["Game 01"]);

    await openUserMenu(page, username);
    await page.getByRole("menuitem", { name: "Logout" }).click();
    await expect(page.getByText("Log in to see your collection")).toBeVisible();
    await expectQuery(page, "");

    await page.goBack();
    await expectQuery(page, "?status=playing");
    await expect(page.getByText("Log in to see your collection")).toBeVisible();
    await expect(titles(page).filter({ hasText: "Game 01" })).toHaveCount(0);
  });

  test("a URL opened while logged out, or kept by an expired session, shows after login", async ({ page }) => {
    await seedGames(page, 13);
    await page.evaluate(() => localStorage.clear());
    await page.goto("/?sort=title-asc&page=2");
    await loginAccount(page, username);
    await expect(titles(page)).toHaveText(["Game 13"]);
    await expectQuery(page, "?sort=title-asc&page=2");

    await page.evaluate(() => localStorage.setItem("vaulted_token", "expired-token"));
    await statusTab(page, "Playing").click();
    await expect(page.getByText("Log in to see your collection")).toBeVisible();
    await expectQuery(page, "?status=playing&sort=title-asc");
    await loginAccount(page, username);
    await expect(titles(page).first()).toHaveText("Game 01");
    await expectQuery(page, "?status=playing&sort=title-asc");
  });

  test("search text with spaces, symbols and accents survives a refresh", async ({ page }) => {
    const text = "Pokémon & #1 100% a+b";
    await search(page).fill(text);
    await expect(page.getByText(`No games match "${text}"`)).toBeVisible();
    await page.reload();
    await expect(search(page)).toHaveValue(text);
    await expect(page.getByText(`No games match "${text}"`)).toBeVisible();
  });
});
