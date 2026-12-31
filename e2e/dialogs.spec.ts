import { test, expect, type Locator, type Page } from "@playwright/test";
import { openStatsModal, openUserMenu, registerAccount, uniqueUsername } from "./helpers";

const TITLE = "The Extraordinarily Long Adventure of Llanfairpwllgwyngyllgogerychwyrndrobwll";
const ACCENT = "rgb(79, 140, 255)";

const dialogButton = (page: Page, name: string) => page.getByRole("dialog").getByRole("button", { name, exact: true });

async function addGames(page: Page, games: object[]) {
  const token = await page.evaluate(() => localStorage.getItem("vaulted_token"));
  for (const [i, game] of games.entries()) {
    const response = await page.request.post("/api/games", {
      headers: { Authorization: `Bearer ${token}` },
      data: { igdbId: 800_000 + i, title: `${TITLE} ${i}`, ...game },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
  }
  // Its rows have an Edit button.
  await page.evaluate(() => localStorage.setItem("vaulted_layout", "list"));
  await page.reload();
}

/** The dialog and its title bar, main action and focus behave as in every other dialog, on a short phone screen. */
async function expectSharedDialog(page: Page, title: string, action: Locator) {
  const dialog = page.getByRole("dialog", { name: title });
  await expect(dialog).toBeVisible();
  await expect(action).toBeInViewport({ ratio: 1 });

  const heading = dialog.getByRole("heading", { level: 2 });
  await expect(heading).toHaveCSS("font-size", "16px");
  await expect(heading).toBeInViewport({ ratio: 1 });
  await expect(dialog.getByRole("button", { name: "Close", exact: true })).toBeInViewport({ ratio: 1 });
  // The title bar is the same in each: a hairline under it, 20px in from the side.
  const bar = heading.locator("xpath=..");
  await expect(bar).toHaveCSS("border-bottom-width", "1px");
  await expect(bar).toHaveCSS("padding-left", "20px");

  const outside = await dialog.evaluate((panel) =>
    [panel, ...panel.querySelectorAll(":not(.sr-only)")]
      .filter((el) => {
        const { left, right } = el.getBoundingClientRect();
        return left < 0 || right > 375;
      })
      .map((el) => el.outerHTML.slice(0, 120))
  );
  expect(outside).toEqual([]);

  // Tab goes round inside the dialog.
  for (const key of ["Shift+Tab", "Tab", "Tab"]) {
    await page.keyboard.press(key);
    expect(await dialog.evaluate((panel) => panel.contains(document.activeElement))).toBe(true);
  }

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
}

test.describe("Dialogs on a short phone screen", () => {
  test.describe.configure({ timeout: 60_000 });
  test.use({ viewport: { width: 375, height: 480 } });

  test("share one look, scroll inside themselves and keep their main action on screen", async ({ page }) => {
    const username = uniqueUsername("dialogs");
    await page.goto("/");

    const login = page.getByRole("banner").getByRole("button", { name: "Login", exact: true });
    await login.click();
    await dialogButton(page, "Create account").first().click();
    await expectSharedDialog(page, "Your account", page.locator("form").getByRole("button", { name: "Create account" }));
    await expect(login).toBeFocused();

    await registerAccount(page, username);
    await addGames(page, [
      { status: "backlog", genres: Array.from({ length: 8 }, (_, id) => ({ id: id + 1, name: `Genre ${id}` })) },
      { status: "backlog" },
    ]);

    const add = page.getByRole("banner").getByRole("button", { name: "Add Game", exact: true });
    await add.click();
    await page.getByRole("searchbox", { name: "Search for a game to add" }).fill("Stats");
    await expect(page.getByRole("group", { name: /^Status for/ }).nth(3)).toBeAttached();
    await expectSharedDialog(page, "Add Game", dialogButton(page, "Done"));
    await expect(add).toBeFocused();

    const edit = page.getByRole("button", { name: `Edit ${TITLE} 0` });
    await edit.click();
    await expectSharedDialog(page, `${TITLE} 0`, dialogButton(page, "Save changes"));
    await expect(edit).toBeFocused();

    const remove = page.getByRole("button", { name: `Remove ${TITLE} 0` });
    await remove.click();
    await expectSharedDialog(page, `Remove ${TITLE} 0?`, dialogButton(page, "Remove"));
    await expect(remove).toBeFocused();

    await openUserMenu(page, username);
    await page.getByRole("menuitem", { name: "Profile" }).click();
    await expectSharedDialog(page, "Profile", dialogButton(page, "Save profile"));
    await expect(page.getByRole("button", { name: `Account: ${username}` })).toBeFocused();

    await openUserMenu(page, username);
    await page.getByRole("menuitem", { name: "Import CSV" }).click();
    await expectSharedDialog(page, "Import Games", dialogButton(page, "Cancel"));

    const stats = page.getByRole("banner").getByRole("button", { name: "Stats", exact: true });
    await openStatsModal(page);
    await expectSharedDialog(page, "Stats", dialogButton(page, "Year in review"));
    await expect(stats).toBeFocused();

    await openStatsModal(page);
    await dialogButton(page, "Year in review").click();
    await expect(page.getByText("Loading your years")).toBeHidden();
    await expectSharedDialog(page, "Year in review", dialogButton(page, "Close"));

    const recommend = page.getByRole("button", { name: "Recommend a Game" });
    await recommend.click();
    await expectSharedDialog(page, "Recommend a Game", dialogButton(page, "Show others"));
    await expect(recommend).toBeFocused();

    await page.getByRole("group", { name: "Filter by status" }).getByRole("button", { name: "Backlog", exact: true }).click();
    const suggest = page.getByRole("button", { name: "Suggest a Game" });
    await suggest.click();
    await expectSharedDialog(page, "Suggest a Game", dialogButton(page, "Start playing"));
    await expect(suggest).toBeFocused();
  });
});

test.describe("Long dialogs on a short phone screen", () => {
  test.use({ viewport: { width: 375, height: 480 } });

  test("a failed Save brings its error into view", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("save_error"));
    await addGames(page, [{ status: "playing" }]);
    await page.route("**/api/games/*", (route) =>
      route.request().method() === "PATCH" ? route.fulfill({ status: 500, json: { error: "Saving broke." } }) : route.fallback()
    );
    await page.getByRole("button", { name: `Edit ${TITLE} 0` }).click();
    await dialogButton(page, "Save changes").click();
    await expect(page.getByRole("dialog").getByRole("alert")).toBeInViewport({ ratio: 1 });
  });

  test("Year in review scrolls by keyboard", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("year_keys"));
    await addGames(page, [{ status: "complete" }]);
    await page.evaluate(async () => {
      const headers = { Authorization: `Bearer ${localStorage.getItem("vaulted_token")}`, "Content-Type": "application/json" };
      const { games } = await (await fetch("/api/games", { headers })).json();
      const response = await fetch(`/api/games/${games[0]._id}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ finishedOn: "2025-12-31" }),
      });
      if (!response.ok) throw new Error(await response.text());
    });
    await openStatsModal(page);
    await dialogButton(page, "Year in review").click();
    const december = page.getByRole("dialog").getByText("December", { exact: true });
    // Also waits for the year to load: a missing row counts as out of the viewport.
    await expect(december).toBeVisible();
    await expect(december).not.toBeInViewport();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("End");
    await expect(december).toBeInViewport();
  });
});

test("Status looks the same in Add Game and Edit, and the search field is a shared field", async ({ page }) => {
  await page.goto("/");
  await registerAccount(page, uniqueUsername("fields"));
  await addGames(page, [{ status: "playing" }]);

  const look = (control: Locator) =>
    control.evaluate((el) => {
      const { height, padding, fontSize, borderRadius, backgroundColor, borderColor } = getComputedStyle(el);
      return { height, padding, fontSize, borderRadius, backgroundColor, borderColor };
    });

  await page.getByRole("button", { name: `Edit ${TITLE} 0` }).click();
  const inEdit = [await look(dialogButton(page, "Playing")), await look(dialogButton(page, "Backlog"))];
  await page.keyboard.press("Escape");

  await page.getByRole("banner").getByRole("button", { name: "Add Game", exact: true }).click();
  const search = page.getByRole("searchbox", { name: "Search for a game to add" });
  await expect(search).toBeFocused();
  await expect(search).toHaveCSS("border-color", ACCENT);
  await expect(search).toHaveCSS("border-radius", "8px");

  await search.fill("Stats");
  const row = page.getByRole("group", { name: /^Status for/ }).first();
  const inAdd = [
    await look(row.getByRole("button", { name: "Playing" })),
    await look(row.getByRole("button", { name: "Backlog" })),
  ];
  expect(inAdd).toEqual(inEdit);
});

test("Status bars in Stats use the Status colors", async ({ page }) => {
  await page.goto("/");
  await registerAccount(page, uniqueUsername("bars"));
  await addGames(page, ["playing", "complete", "backlog", "dropped"].map((status) => ({ status })));
  await openStatsModal(page);

  for (const [label, color] of [
    ["Playing", ACCENT],
    ["Complete", "rgb(63, 191, 127)"],
    ["Backlog", "rgb(139, 147, 163)"],
    ["Dropped", "rgb(224, 101, 95)"],
  ]) {
    const row = page.getByRole("dialog").locator("dl > div").filter({ has: page.getByText(label, { exact: true }) });
    await expect(row.locator("[style*=width]"), label).toHaveCSS("background-color", color);
  }
});
