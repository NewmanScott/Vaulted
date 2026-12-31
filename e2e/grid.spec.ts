import { devices, expect, test, type Locator, type Page } from "@playwright/test";
import { contrast, registerAccount, seedGames, uniqueUsername, waitForPatch } from "./helpers";

const LONG = `The Extraordinarily Long Adventure of a Game Whose Title Never Seems to End ${"x".repeat(60)}`;
const NOTES = "Stopped at the second boss";
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 375, height: 740 };

async function addGame(page: Page, igdbId: number, title: string, { coverUrl = null, ...changes }: { coverUrl?: string | null; rating?: number | null } = {}) {
  const token = await page.evaluate(() => localStorage.getItem("vaulted_token"));
  const headers = { Authorization: `Bearer ${token}` };
  const added = await page.request.post("/api/games", {
    headers,
    data: { igdbId, title, coverUrl, releaseYear: 2017, status: "backlog" },
  });
  expect(added.ok(), await added.text()).toBeTruthy();
  const changed = await page.request.patch(`/api/games/${(await added.json())._id}`, {
    headers,
    data: { rating: 7, notes: NOTES, ...changes },
  });
  expect(changed.ok(), await changed.text()).toBeTruthy();
}

const card = (page: Page, title: string) =>
  page.locator("[data-game-id]").filter({ has: page.getByRole("heading", { name: title, level: 3, exact: true }) });
const cover = (page: Page, title: string) => page.locator("main").getByRole("link", { name: title, exact: true });
const box = async (locator: Locator) => (await locator.boundingBox())!;

/** A long title, a Game with cover art and one without: one row on a desktop. */
async function addThreeGames(page: Page) {
  await page.route("https://images.example/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="teal"/></svg>',
    })
  );
  await addGame(page, 1, "Bare");
  await addGame(page, 2, "Covered", { coverUrl: "https://images.example/cover.svg" });
  await addGame(page, 3, LONG);
  await page.reload();
  await expect(card(page, "Bare")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await registerAccount(page, uniqueUsername("grid"));
});

test("the grid has two, three, four or five covers per row, and the default page fills rows of five", async ({ page }) => {
  await seedGames(page, 11);
  await page.reload();
  await expect(page.getByText("Showing 1–10 of 11 games")).toBeVisible();

  const cardsPerRow = () =>
    page.locator("[data-game-id]").evaluateAll((cards) => {
      const rows = new Map<number, number>();
      for (const card of cards) {
        const top = Math.round(card.getBoundingClientRect().top);
        rows.set(top, (rows.get(top) ?? 0) + 1);
      }
      return [...rows.values()];
    });

  for (const [width, rows] of [
    [375, [2, 2, 2, 2, 2]],
    [700, [3, 3, 3, 1]],
    [1100, [4, 4, 2]],
    [1280, [5, 5]],
    [1440, [5, 5]],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(cardsPerRow, { message: `cards per row at ${width}px` }).toEqual(rows);
  }
});

for (const [name, viewport] of [["desktop", DESKTOP], ["phone", PHONE]] as const) {
  test(`the grid shows large covers that line up on a ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await addThreeGames(page);

    const [bare, covered, long] = [await box(cover(page, "Bare")), await box(cover(page, "Covered")), await box(cover(page, LONG))];
    for (const { width, height } of [bare, covered, long]) {
      expect(width).toBeCloseTo(bare.width, 0);
      expect(height).toBeCloseTo((bare.width * 4) / 3, 0);
    }
    if (viewport === DESKTOP) {
      expect(bare.width).toBeGreaterThan(220);
      expect(covered.x + covered.width + 20).toBeCloseTo(bare.x, 0);
    }
    await expect(card(page, "Bare")).toContainText("No cover");
    await expect(card(page, "Covered")).not.toContainText("No cover");

    // The newest two share a row at both widths.
    const status = (title: string) => card(page, title).getByRole("button", { name: /^Status:/ });
    expect((await box(status(LONG))).y).toBeCloseTo((await box(status("Covered"))).y, 0);
    const heading = await box(page.getByRole("heading", { name: LONG }));
    expect(heading.x + heading.width).toBeLessThanOrEqual(long.x + long.width + 1);
    expect(await page.locator("main").evaluate((main) => main.scrollWidth - main.clientWidth)).toBe(0);

    await expect(status("Bare")).toHaveText("Backlog");
    await expect(card(page, "Bare").getByRole("button", { name: /^Rating:/ })).toHaveText("7");
    await expect(card(page, "Bare")).not.toContainText(NOTES);
    await expect(card(page, "Bare")).not.toContainText("2017");
  });

  test(`the list shows Notes and release year on a ${name}`, async ({ page }) => {
    await page.evaluate(() => localStorage.setItem("vaulted_layout", "list"));
    await page.setViewportSize(viewport);
    await addThreeGames(page);

    await expect(card(page, "Bare").getByText(NOTES)).toBeVisible();
    await expect(card(page, "Bare")).toContainText("2017·Backlog");
    await expect(card(page, "Bare").getByRole("button", { name: /^Rating:/ })).toHaveText("7");
    expect(await page.locator("main").evaluate((main) => main.scrollWidth - main.clientWidth)).toBe(0);
  });
}

for (const layout of ["grid", "list"]) {
  test(`a Rating shows on its own color in the ${layout}, and a quick change recolors it at once`, async ({ page }) => {
    await page.evaluate((saved) => localStorage.setItem("vaulted_layout", saved), layout);
    await addGame(page, 1, "Worst", { rating: 0 });
    await addGame(page, 2, "Middling", { rating: 5 });
    await addGame(page, 3, "Best", { rating: 10 });
    await addGame(page, 4, "Unrated", { rating: null });
    await page.reload();

    const trigger = (title: string) => card(page, title).getByRole("button", { name: /^Rating:/ });
    const number = (title: string, rating: number) => trigger(title).getByText(String(rating), { exact: true });
    for (const [title, rating, color] of [
      ["Worst", 0, "rgb(127, 29, 29)"],
      ["Middling", 5, "rgb(74, 56, 37)"],
      ["Best", 10, "rgb(20, 83, 45)"],
    ] as const) {
      await expect(number(title, rating)).toHaveCSS("background-color", color);
      const text = await number(title, rating).evaluate((el) => getComputedStyle(el).color);
      expect(contrast(text, color)).toBeGreaterThanOrEqual(4.5);
    }
    await expect(trigger("Unrated")).toHaveText("Not rated");

    // Held, so the new color can't have come from the server.
    let save = () => {};
    const held = new Promise<void>((resolve) => (save = resolve));
    await page.route("**/api/games/*", async (route) => {
      if (route.request().method() === "PATCH") await held;
      await route.fallback();
    });
    await trigger("Worst").click();
    await page.getByRole("radio", { name: "Rating 10 of 10" }).click();
    await expect(number("Worst", 10)).toHaveCSS("background-color", "rgb(20, 83, 45)");
    await Promise.all([waitForPatch(page), save()]);
  });
}

test("A cover, Edit and Remove work by keyboard on a grid card", async ({ page }) => {
  await addThreeGames(page);

  await cover(page, "Bare").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Bare", level: 2 })).toBeVisible();
  await page.goBack();
  await expect(cover(page, "Bare")).toBeFocused();

  // Past the Status and the Rating.
  for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
  const edit = page.getByRole("button", { name: "Edit Bare" });
  await expect(edit).toBeFocused();
  await expect(edit).toHaveCSS("opacity", "1");
  const [button, image] = [await box(edit), await box(cover(page, "Bare"))];
  expect(button.x - image.x).toBeCloseTo(8, 0);
  expect(button.y - image.y).toBeCloseTo(8, 0);
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Bare" });
  await dialog.getByRole("radio", { name: "Rating 9 of 10" }).click();
  await Promise.all([waitForPatch(page), dialog.getByRole("button", { name: "Save changes" }).click()]);
  await expect(card(page, "Bare").getByRole("button", { name: /^Rating:/ })).toHaveText("9");
  await expect(edit).toBeFocused();

  await page.keyboard.press("Tab");
  const remove = page.getByRole("button", { name: "Remove Bare" });
  await expect(remove).toBeFocused();
  await expect(remove).toHaveCSS("opacity", "1");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Remove Bare?" })).toBeVisible();
});

test("a panel opens clear of the page controls", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  await addThreeGames(page);
  for (const [trigger, panel] of [
    [/^Status:/, page.getByRole("menu")],
    [/^Rating:/, page.getByRole("dialog")],
  ] as const) {
    await card(page, "Bare").getByRole("button", { name: trigger }).click();
    const opened = await box(panel);
    expect(opened.y + opened.height).toBeLessThanOrEqual((await box(page.locator("footer"))).y);
    await page.keyboard.press("Escape");
  }
});

test("a failed load offers another try, and never says the Collection is empty", async ({ page }) => {
  await seedGames(page, 1);
  let failing = true;
  await page.route("**/api/games?*", (route) =>
    failing ? route.fulfill({ status: 500, json: { error: "The shelf fell over." } }) : route.fallback()
  );
  await page.reload();
  await expect(page.getByRole("alert")).toContainText("The shelf fell over.");
  await expect(page.getByText("Your collection is empty.")).toBeHidden();
  await expect(page.getByText("No games", { exact: true })).toBeHidden();

  failing = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(card(page, "Game 01")).toBeVisible();
  await expect(page.getByRole("alert")).toBeHidden();
});

test("the first load never flashes the empty screen", async ({ page }) => {
  await seedGames(page, 1);
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.body?.innerText.includes("Your collection is empty.")) document.documentElement.dataset.flashed = "yes";
    }).observe(document, { childList: true, subtree: true });
  });
  await page.reload();
  await expect(card(page, "Game 01")).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-flashed", "yes");
});

test("the page controls stay clear of their summary", async ({ page }) => {
  await seedGames(page, 49);
  await page.setViewportSize({ width: 640, height: 900 });
  await page.reload();
  const summary = await box(page.getByText("Showing 1–10 of 49 games"));
  const controls = await box(page.getByRole("button", { name: "Previous page" }));
  expect(summary.x + summary.width).toBeLessThanOrEqual(controls.x);
});

test.describe("on a touch screen", () => {
  const { defaultBrowserType: _, ...phone } = devices["Pixel 7"];
  test.use(phone);

  test("a cover, Edit and Remove work by touch", async ({ page }) => {
    await addThreeGames(page);
    await cover(page, "Bare").tap();
    await expect(page.getByRole("heading", { name: "Bare", level: 2 })).toBeVisible();
    await page.goBack();

    const edit = page.getByRole("button", { name: "Edit Bare" });
    await expect(edit).toHaveCSS("opacity", "1");
    await edit.tap();
    await page.getByRole("dialog", { name: "Bare" }).getByRole("button", { name: "Close", exact: true }).tap();

    const remove = page.getByRole("button", { name: "Remove Bare" });
    await expect(remove).toHaveCSS("opacity", "1");
    await remove.tap();
    await page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).tap();
    await expect(card(page, "Bare")).toBeHidden();
  });
});
