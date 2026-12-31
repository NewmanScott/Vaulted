import { test, expect, type Page } from "@playwright/test";
import {
  addGameWithStatus,
  finishAddingGames,
  loginAccount,
  openAddGameModal,
  openUserMenu,
  registerAccount,
  seedGames,
  statusTab,
  TEST_PASSWORD,
  uniqueUsername,
  waitForPatch,
} from "./helpers";

const TITLE = "Playwright Test Game";
const main = (page: Page) => page.locator("main");
const heading = (page: Page, title = TITLE) => main(page).getByRole("heading", { name: title, level: 2 });
const own = (page: Page) => page.getByRole("region", { name: "Your Collection" });
const editButton = (page: Page) => main(page).getByRole("button", { name: "Edit", exact: true });
const fact = (page: Page, label: string) =>
  main(page).getByRole("term").filter({ hasText: new RegExp(`^${label}$`) }).locator("xpath=following-sibling::dd[1]");
const cover = (page: Page, title: string) => main(page).getByRole("link", { name: title, exact: true });
const path = (page: Page) => {
  const { pathname, search } = new URL(page.url());
  return pathname + search;
};
const addButton = (page: Page) => own(page).getByRole("button", { name: "Add to Collection" });

let username: string;
test.beforeEach(async ({ page }) => {
  username = uniqueUsername("title");
  await page.goto("/");
  await registerAccount(page, username);
});

test("shows what the Catalog has of a title, and leaves out the rest", async ({ page }) => {
  await page.goto("/titles/1001");
  await expect(heading(page)).toBeVisible();
  await expect(page).toHaveTitle(`${TITLE} · Vaulted`);
  await expect(main(page).getByText("2024", { exact: true })).toBeVisible();
  await expect(fact(page, "Publisher")).toHaveText("Test Publisher");
  await expect(fact(page, "Available platforms")).toHaveText("PC (Microsoft Windows), Nintendo Switch, PlayStation 5");
  await expect(fact(page, "Genres")).toHaveText("Role-playing (RPG), Adventure");

  await page.goto("/titles/1002");
  await expect(heading(page, "Backlog Game")).toBeVisible();
  for (const label of ["Publisher", "Available platforms", "Genres"]) await expect(fact(page, label)).toHaveCount(0);
});

for (const layout of ["grid", "list"]) {
  test(`a cover in the ${layout} opens the page, and going back returns to the same view`, async ({ page }) => {
    await page.evaluate((saved) => localStorage.setItem("vaulted_layout", saved), layout);
    await seedGames(page, 13);
    await page.goto("/?search=game&status=playing&sort=title-asc&page=2");
    const view = "/?search=game&status=playing&sort=title-asc&page=2";
    const titles = main(page).getByRole("heading", { level: 3 });
    await expect(titles).toHaveText(["Game 11", "Game 12", "Game 13"]);

    await cover(page, "Game 12").click();
    await expect(heading(page, "Game 12")).toBeVisible();
    expect(path(page)).toBe("/titles/900012");
    await expect(page.getByRole("group", { name: "Filter by status" })).toHaveCount(0);
    // The Status shortcuts would change the view being kept.
    await page.keyboard.press("5");

    await page.goBack();
    await expect(titles).toHaveText(["Game 11", "Game 12", "Game 13"]);
    expect(path(page)).toBe(view);
    await expect(cover(page, "Game 12")).toBeFocused();
    await expect(page).toHaveTitle("Vaulted");

    await page.goForward();
    await expect(heading(page, "Game 12")).toBeVisible();
    await page.reload();
    await expect(heading(page, "Game 12")).toBeVisible();
    await page.getByRole("link", { name: "Back to Collection" }).click();
    await expect(titles).toHaveText(["Game 11", "Game 12", "Game 13"]);
    expect(path(page)).toBe(view);
  });
}

test("going back keeps the scroll position", async ({ page }) => {
  await seedGames(page, 10);
  await page.reload();
  await cover(page, "Game 01").scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(100);
  await cover(page, "Game 01").click();
  await expect(heading(page, "Game 01")).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.goBack();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before);
});

test("a cover opens in a new tab when asked to", async ({ page, context }) => {
  await seedGames(page, 1);
  await page.reload();
  const opened = context.waitForEvent("page");
  await cover(page, "Game 01").click({ modifiers: ["ControlOrMeta"] });
  await expect(heading(await opened, "Game 01")).toBeVisible();
  expect(path(page)).toBe("/");
});

test("a title in the Collection can be edited from its cover by keyboard, and shows nothing of the player's own", async ({ page }) => {
  await addGameWithStatus(page, TITLE, "backlog");
  await statusTab(page, "Backlog").click();
  await cover(page, TITLE).focus();
  await page.keyboard.press("Enter");
  await expect(heading(page)).toBeVisible();
  await expect(own(page)).toHaveCount(0);

  const edit = editButton(page);
  await edit.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: TITLE });
  await dialog.getByRole("radio", { name: "Rating 9 of 10" }).click();
  await dialog.getByRole("button", { name: "Complete" }).click();
  await Promise.all([waitForPatch(page), dialog.getByRole("button", { name: "Save changes" }).click()]);
  await expect(edit).toBeFocused();
  await expect(own(page)).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("radio", { name: "Rating 9 of 10" })).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  // It left the Backlog, so the view it came from no longer shows it.
  await page.goBack();
  await expect(statusTab(page, "Backlog")).toHaveAttribute("aria-pressed", "true");
  await expect(cover(page, TITLE)).toHaveCount(0);
});

test("a title found in Add Game opens its page, and can be added there", async ({ page }) => {
  await page.goto("/?status=dropped");
  await openAddGameModal(page);
  await page.getByRole("searchbox", { name: "Search for a game to add" }).fill("Playwright");
  await page.getByRole("dialog").getByRole("link", { name: TITLE }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(heading(page)).toBeVisible();
  await expect(main(page)).toBeFocused();

  await own(page).getByRole("button", { name: "Backlog", exact: true }).click();
  await addButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(editButton(page)).toBeFocused();
  await expect(page.getByText(`Added ${TITLE} to Backlog.`)).toBeVisible();

  await page.goBack();
  await expect(statusTab(page, "Dropped")).toHaveAttribute("aria-pressed", "true");
  expect(path(page)).toBe("/?status=dropped");
});

test("a title added in Add Game while its page is open turns into the player's own", async ({ page }) => {
  await page.goto("/titles/1002");
  await expect(addButton(page)).toBeVisible();
  await openAddGameModal(page);
  await page.getByRole("searchbox", { name: "Search for a game to add" }).fill("Backlog Game");
  await page.getByRole("button", { name: "Add Backlog Game to collection" }).click();
  await finishAddingGames(page);
  await expect(editButton(page)).toBeVisible();
  expect(path(page)).toBe("/titles/1002");
});

test("says when a title can't be added, or is already there from another tab", async ({ page }) => {
  await page.goto("/titles/1001");
  let failing = true;
  await page.route("**/api/games", (route) =>
    failing ? route.fulfill({ status: 500, json: { error: "The shelf fell over." } }) : route.fallback()
  );
  await addButton(page).click();
  await expect(own(page).getByRole("alert")).toHaveText("The shelf fell over.");

  failing = false;
  const token = await page.evaluate(() => localStorage.getItem("vaulted_token"));
  const added = await page.request.post("/api/games", {
    headers: { Authorization: `Bearer ${token}` },
    data: { igdbId: 1001, title: TITLE, status: "dropped" },
  });
  expect(added.ok()).toBeTruthy();
  await addButton(page).click();
  await expect(editButton(page)).toBeVisible();
});

test("a removed Game can't be edited from its page during Undo, and can be added again after", async ({ page }) => {
  await addGameWithStatus(page, TITLE, "playing");
  await cover(page, TITLE).click();
  await expect(editButton(page)).toBeVisible();
  await page.goBack();
  await page.getByRole("button", { name: `Remove ${TITLE}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click();
  await page.goForward();
  await expect(own(page)).toHaveText("Removed from your Collection.");
  await expect(addButton(page)).toBeVisible({ timeout: 15_000 });
});

test("says when a title is unknown", async ({ page }) => {
  for (const id of ["424242", "abc"]) {
    await page.goto(`/titles/${id}`);
    await expect(main(page).getByRole("alert")).toContainText("Title not found");
  }
  await page.getByRole("link", { name: "Back to Collection" }).click();
  await expect(page.getByText("Your collection is empty.")).toBeVisible();
  expect(path(page)).toBe("/");
});

test("says when the Catalog can't be reached, and still lets the player edit their Game", async ({ page }) => {
  await addGameWithStatus(page, TITLE, "playing");
  const message = "The Catalog isn't answering right now. Try again in a moment.";
  let down = true;
  await page.route("**/api/igdb/titles/*", (route) =>
    down ? route.fulfill({ status: 502, json: { error: message } }) : route.fallback()
  );
  await page.goto("/titles/1002");
  await expect(main(page).getByRole("alert")).toContainText(message);

  await page.goto("/titles/1001");
  await expect(main(page).getByRole("alert")).toContainText(message);
  await expect(fact(page, "Genres")).toHaveText("Role-playing (RPG), Adventure");
  await expect(editButton(page)).toBeVisible();

  down = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(fact(page, "Publisher")).toHaveText("Test Publisher");
  await expect(main(page).getByRole("alert")).toHaveCount(0);
});

test("asks for a login, then shows the title", async ({ page }) => {
  await page.goto("/titles/1001");
  await expect(heading(page)).toBeVisible();
  await openUserMenu(page, username);
  await page.getByRole("menuitem", { name: "Logout" }).click();
  await expect(page.getByText("Log in to see this title")).toBeVisible();
  await expect(heading(page)).toHaveCount(0);

  await page.reload();
  await expect(page.getByText("Log in to see this title")).toBeVisible();
  await loginAccount(page, username);
  await expect(heading(page)).toBeVisible();
  expect(path(page)).toBe("/titles/1001");
});

test("fits a 375px screen, with Add right under the cover and title, and Edit on the cover", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/titles/1001");
  await expect(addButton(page)).toBeInViewport({ ratio: 1 });
  expect(await main(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  const top = async (locator: ReturnType<typeof own>) => (await locator.boundingBox())!.y;
  expect(await top(heading(page))).toBeLessThan(await top(own(page)));
  expect(await top(own(page))).toBeLessThan(await top(fact(page, "Publisher")));

  await addButton(page).click();
  const edit = editButton(page);
  await expect(edit).toBeInViewport({ ratio: 1 });
  const box = (await edit.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  const image = (await edit.locator("..").boundingBox())!;
  expect([box.x - image.x, box.y - image.y]).toEqual([8, 8]);
});

test("Back to Collection keeps the view after going from title to title and refreshing", async ({ page }) => {
  await addGameWithStatus(page, TITLE, "backlog");
  await page.goto("/?status=backlog");
  await cover(page, TITLE).click();
  await expect(heading(page)).toBeVisible();

  const openFromSearch = async (title: string) => {
    await openAddGameModal(page);
    await page.getByRole("searchbox", { name: "Search for a game to add" }).fill(title);
    await page.getByRole("dialog").getByRole("link", { name: title, exact: true }).click();
    await expect(heading(page, title)).toBeVisible();
  };
  await openFromSearch("Vault Bottom Pick");
  const entries = await page.evaluate(() => history.length);
  // The page already open isn't a new place to go back from.
  await openFromSearch("Vault Bottom Pick");
  expect(await page.evaluate(() => history.length)).toBe(entries);

  await page.reload();
  await page.getByRole("link", { name: "Back to Collection" }).click();
  await expect(cover(page, TITLE)).toBeVisible();
  expect(path(page)).toBe("/?status=backlog");
});

test("an Add answered after going back leaves the view alone", async ({ page }) => {
  await page.goto("/?status=dropped");
  await openAddGameModal(page);
  await page.getByRole("searchbox", { name: "Search for a game to add" }).fill("Playwright");
  await page.getByRole("dialog").getByRole("link", { name: TITLE }).click();

  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/api/games", async (route) => {
    if (route.request().method() === "POST") await held;
    await route.continue();
  });
  await addButton(page).click();
  await page.goBack();
  await expect(statusTab(page, "Dropped")).toBeVisible();
  answer();
  await expect(page.getByText(`Added ${TITLE} to Playing.`)).toBeVisible();
  await expect(statusTab(page, "Dropped")).toHaveAttribute("aria-pressed", "true");
  expect(path(page)).toBe("/?status=dropped");
});

test("focus goes to the cover once a dialog left open by Back closes", async ({ page }) => {
  await addGameWithStatus(page, TITLE, "playing");
  await cover(page, TITLE).click();
  await editButton(page).click();
  await expect(page.getByRole("dialog", { name: TITLE })).toBeVisible();
  await page.goBack();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(cover(page, TITLE)).toBeFocused();
});

for (const closes of ["during", "before"]) {
  test(`focus goes to the cover when the dialog closes ${closes} a load of the Collection`, async ({ page }) => {
    await addGameWithStatus(page, TITLE, "playing");
    await cover(page, TITLE).click();
    await expect(heading(page)).toBeVisible();
    // The view isn't known after a refresh, so going back to it loads it, held here until it is let go.
    await page.reload();
    await editButton(page).click();
    await expect(page.getByRole("dialog", { name: TITLE })).toBeVisible();
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    await page.route("**/api/games?*status=playing*", async (route) => {
      await held;
      await route.continue();
    });

    await page.goBack();
    const loading = page.getByText("Loading your games…");
    if (closes === "during") await expect(loading).toBeAttached();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(loading).toBeAttached();
    answer();
    await expect(cover(page, TITLE)).toBeFocused();
  });
}

test("shows what all players made of a title, following the player's own changes", async ({ page }) => {
  // A title of this test's own: the other tests add the fixtures' titles at the same time.
  const igdbId = 1_000_000_000 + Math.floor(Math.random() * 1_000_000_000);
  const details = { igdbId, title: "Shared Game", coverUrl: null, releaseYear: null, genres: [], platforms: [], publishers: [] };
  await page.route(`**/api/igdb/titles/${igdbId}`, (route) => route.fulfill({ json: details }));
  const all = page.getByRole("region", { name: "All players" });
  const total = (label: string) =>
    all.getByRole("term").filter({ hasText: new RegExp(`^${label}$`) }).locator("xpath=following-sibling::dd[1]");

  await page.goto(`/titles/${igdbId}`);
  await expect(all).toContainText("No player has this title yet.");
  await expect(all.getByRole("term")).toHaveCount(0);

  for (const rating of [9, 8]) {
    const account = await page.request.post("/api/auth/register", {
      data: { username: uniqueUsername("other"), password: TEST_PASSWORD },
    });
    const headers = { Authorization: `Bearer ${(await account.json()).token}` };
    const added = await page.request.post("/api/games", { headers, data: { ...details, status: "complete" } });
    const rated = await page.request.patch(`/api/games/${(await added.json())._id}`, { headers, data: { rating } });
    expect(rated.ok()).toBeTruthy();
  }

  await addButton(page).click();
  await expect(total("Playing")).toHaveText("1");
  await expect(total("Complete")).toHaveText("2");
  await expect(total("Backlog")).toHaveText("0");
  await expect(total("Ratings")).toHaveText("2");
  await expect(total("Average Rating")).toHaveText("Not enough Ratings yet");

  await editButton(page).click();
  await page.getByRole("dialog").getByRole("radio", { name: "Rating 5 of 10" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();
  await expect(total("Ratings")).toHaveText("3");
  await expect(total("Average Rating")).toHaveText("7.3 / 10");

  // The change is saved, but the Collection can't be loaded again after it.
  await page.route("**/api/games?*", (route) => route.fulfill({ status: 500, json: { error: "The shelf fell over." } }));
  await editButton(page).click();
  await page.getByRole("dialog").getByRole("radio", { name: "Not rated" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();
  await expect(total("Ratings")).toHaveText("2");
  await expect(total("Average Rating")).toHaveText("Not enough Ratings yet");

  await page.setViewportSize({ width: 375, height: 740 });
  expect(await main(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
});

test("says when the totals can't be loaded, and gets them on another try", async ({ page }) => {
  let down = true;
  await page.route("**/api/games/title/*/totals", (route) =>
    down ? route.fulfill({ status: 500, json: { error: "The shelf fell over." } }) : route.fallback()
  );
  await page.goto("/titles/1001");
  const all = page.getByRole("region", { name: "All players" });
  await expect(all.getByRole("alert")).toHaveText("The shelf fell over.");
  await expect(addButton(page)).toBeVisible();

  down = false;
  await all.getByRole("button", { name: "Try again" }).click();
  await expect(all).toBeVisible();
  await expect(all.getByRole("alert")).toHaveCount(0);
});
