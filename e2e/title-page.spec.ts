import { test, expect, type Locator, type Page } from "@playwright/test";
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
const underName = (page: Page, title = TITLE) => heading(page, title).locator("xpath=following-sibling::*[1]");
const own = (page: Page) => page.getByRole("region", { name: "Your Collection" });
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
  await expect(underName(page)).toHaveText("March 1, 2024");
  await expect(fact(page, "Developers")).toHaveText("Test Studio, Test Publisher");
  await expect(fact(page, "Publisher")).toHaveText("Test Publisher");
  await expect(fact(page, "Available platforms")).toHaveText("PC (Microsoft Windows), Nintendo Switch, PlayStation 5");
  await expect(fact(page, "Genres")).toHaveText("Role-playing (RPG), Adventure");

  await page.goto("/titles/1002");
  await expect(heading(page, "Backlog Game")).toBeVisible();
  // The Catalog knows only its year, which is all that is under the name: no summary, and nothing in its place.
  await expect(heading(page, "Backlog Game").locator("xpath=following-sibling::*")).toHaveText(["2020"]);
  for (const label of ["Developers?", "Publishers?", "Available platforms", "Genres"]) {
    await expect(fact(page, label)).toHaveCount(0);
  }

  await page.goto("/titles/1012");
  await expect(underName(page, "Stats Refresh Game")).toHaveText("Q2 2024");
  await expect(fact(page, "Developer")).toHaveText("Window Works");
});

for (const timezoneId of ["Pacific/Pago_Pago", "Pacific/Kiritimati"]) {
  test.describe(`in ${timezoneId}`, () => {
    test.use({ timezoneId });
    test("the release date is the same day", async ({ page }) => {
      await page.goto("/titles/1001");
      await expect(underName(page)).toHaveText("March 1, 2024");
    });
  });
}

test("shows a title's summary, cutting a long one until asked for the rest", async ({ page }) => {
  const summary = (text: string) => main(page).getByText(text);
  const more = main(page).getByRole("button", { name: "Show more" });
  const less = main(page).getByRole("button", { name: "Show less" });
  const height = async () => (await summary("A lighthouse keeper").boundingBox())!.height;

  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    await page.goto("/titles/1001");
    await expect(more).toBeVisible();
    const cut = await height();

    await more.focus();
    await page.keyboard.press("Enter");
    await expect(less).toBeFocused();
    expect(await height()).toBeGreaterThan(cut);
    expect(await main(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);

    await page.keyboard.press("Enter");
    await expect(more).toBeFocused();
    await expect(more).toBeInViewport({ ratio: 1 });
    expect(await height()).toBe(cut);
  }

  await page.goto("/titles/1012");
  await expect(summary("A short puzzle about opening windows.")).toBeVisible();
  await expect(more).toHaveCount(0);
});

const shots = (page: Page) => page.getByRole("region", { name: "Screenshots" });
const viewer = (page: Page) => page.getByRole("dialog");

const allPlayers = (page: Page) => page.getByRole("region", { name: "All players" });
const box = async (locator: Locator) => (await locator.boundingBox())!;
const overflow = (page: Page) => main(page).evaluate((el) => el.scrollWidth - el.clientWidth);
/** Each box starts below the end of the one before. */
const expectStacked = async (...parts: Locator[]) => {
  const boxes = await Promise.all(parts.map(box));
  for (let i = 1; i < boxes.length; i++) expect(boxes[i].y).toBeGreaterThanOrEqual(boxes[i - 1].y + boxes[i - 1].height);
};

for (const width of [1024, 1280]) {
  test(`from ${width}px what it is, what it looks like and the decision are side by side`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.route("**/api/igdb/titles/1001/similar", (route) =>
      route.fulfill({ json: [{ igdbId: 1002, title: "Backlog Game", coverUrl: null }] })
    );
    await page.goto("/titles/1001");
    await expect(similar(page)).toBeVisible();
    await expect(allPlayers(page)).toContainText(/Rating|No player/);

    await expectStacked(fact(page, "Developers"), fact(page, "Publisher"), fact(page, "Genres"), fact(page, "Available platforms"));
    await expectStacked(heading(page), underName(page), shots(page), similar(page));
    await expectStacked(own(page), allPlayers(page));
    const [left, middle, right] = [await box(fact(page, "Genres")), await box(shots(page)), await box(own(page))];
    expect(left.x + left.width).toBeLessThan(middle.x);
    expect(middle.x + middle.width).toBeLessThan(right.x);
    const top = (await box(heading(page))).y;
    expect(Math.abs((await box(own(page))).y - top)).toBeLessThan(8);
    expect(await overflow(page)).toBe(0);

    // Tab goes down each column in turn.
    await main(page).getByRole("button", { name: "Show more" }).focus();
    for (let i = 1; i <= 6; i++) {
      await page.keyboard.press("Tab");
      await expect(shots(page).getByRole("button", { name: `Screenshot ${i} of 6` })).toBeFocused();
    }
    await page.keyboard.press("Tab");
    await expect(similar(page).getByRole("link")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(own(page).getByRole("button", { name: "Playing" })).toBeFocused();
  });
}

test("the loading shape has the columns of the page it stands for", async ({ page }) => {
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/api/igdb/titles/1001", async (route) => {
    await held;
    await route.continue();
  });
  const columns = (parent: string) =>
    main(page).locator(`${parent} > div`).evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).filter(({ width }) => width > 0).map(({ x, y, width }) => ({ x, y, width })));
  await page.goto("/titles/1001");
  await expect(page.getByText("Loading title…")).toBeAttached();
  const shape: Record<number, unknown> = {};
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    shape[width] = await columns("[aria-hidden].animate-pulse");
  }
  answer();
  await expect(heading(page)).toBeVisible();
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await expect.poll(() => columns("article")).toEqual(shape[width]);
  }
});

test("for a title in the Collection, All players is at the top of the right column", async ({ page }) => {
  await addGameWithStatus(page, TITLE, "backlog");
  await page.goto("/titles/1001");
  await expect(allPlayers(page)).toContainText("Backlog");
  await expect(own(page)).toHaveCount(0);
  const [name, shot, totals] = [await box(heading(page)), await box(shots(page)), await box(allPlayers(page))];
  expect(totals.x).toBeGreaterThan(shot.x + shot.width);
  expect(Math.abs(totals.y - name.y)).toBeLessThan(8);
});

test("the Status chosen stays when the screen is turned", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("/titles/1001");
  const dropped = own(page).getByRole("button", { name: "Dropped" });
  await dropped.click();
  await page.setViewportSize({ width: 768, height: 1024 });
  await expectStacked(underName(page), own(page), shots(page));
  await expect(dropped).toHaveAttribute("aria-pressed", "true");
});

test("an Add under way when the screen is turned goes on, and still says when it fails", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/api/games", async (route) => {
    await held;
    await route.fulfill({ status: 500, json: { error: "The shelf fell over." } });
  });
  await page.goto("/titles/1001");
  await addButton(page).click();
  const adding = own(page).getByRole("button", { name: "Adding…" });
  await expect(adding).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(adding).toBeVisible();
  answer();
  const alert = own(page).getByRole("alert");
  await expect(alert).toHaveText("The shelf fell over.");
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(alert).toBeVisible();
});

test("shows one large screenshot with the others in a strip below it, at every width", async ({ page }) => {
  const shot = shots(page).getByRole("button");
  for (const width of [375, 640, 1023, 1024, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    await page.goto("/titles/1001");
    await expect(shot).toHaveCount(6);
    const [first, ...strip] = await shot.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
    for (const { width, height } of [first, ...strip]) expect(width / height).toBeCloseTo(16 / 9, 1);
    for (const { y, width } of strip) {
      expect(y).toBe(strip[0].y);
      expect(y).toBeGreaterThan(first.bottom);
      expect(width).toBeLessThan(first.width / 4);
    }
    expect(strip[4].right).toBeCloseTo(first.right, 0);
    expect(await overflow(page)).toBe(0);
  }
  for (let i = 0; i < 6; i++) await expect(shot.nth(i)).toHaveAccessibleName(`Screenshot ${i + 1} of 6`);
});

test("with one screenshot there is no strip, and with none what follows moves up", async ({ page }) => {
  await page.goto("/titles/1012");
  await expect(similar(page)).toBeVisible();
  await expect(shots(page).getByRole("button")).toHaveCount(1);
  const only = await box(shots(page).getByRole("button"));
  expect((await box(shots(page))).height).toBeCloseTo(only.height, 0);

  await page.route("**/api/igdb/titles/1002/similar", (route) =>
    route.fulfill({ json: [{ igdbId: 1012, title: "Stats Refresh Game", coverUrl: null }] })
  );
  await page.goto("/titles/1002");
  await expect(similar(page)).toBeVisible();
  await expect(shots(page)).toHaveCount(0);
  const year = await box(underName(page, "Backlog Game"));
  expect((await box(similar(page))).y - (year.y + year.height)).toBeLessThan(48);
});

test("a screenshot opens larger, with the others a key or a button away", async ({ page }) => {
  await page.goto("/titles/1001");
  const second = shots(page).getByRole("button", { name: "Screenshot 2 of 6" });
  const showing = async (number: number) => {
    await expect(viewer(page)).toHaveAccessibleName(`Screenshot ${number} of 6`);
    const src = await shots(page).getByRole("button").nth(number - 1).locator("img").getAttribute("src");
    await expect(viewer(page).locator("img")).toHaveAttribute("src", src!);
  };
  await second.focus();
  await page.keyboard.press("Enter");
  await showing(2);
  const small = (await second.boundingBox())!;
  expect((await viewer(page).locator("img").boundingBox())!.width).toBeGreaterThan(small.width * 2);

  await page.keyboard.press("ArrowRight");
  await showing(3);
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await showing(1);
  await page.keyboard.press("ArrowLeft");
  await showing(6);
  await viewer(page).getByRole("button", { name: "Next" }).click();
  await showing(1);
  await viewer(page).getByRole("button", { name: "Previous" }).click();
  await showing(6);
  await page.keyboard.press("ArrowRight");
  await showing(1);

  await page.keyboard.press("Escape");
  await expect(viewer(page)).toHaveCount(0);
  await expect(second).toBeFocused();
});

test("an open screenshot fits small screens, and a lone one has no others to go to", async ({ page }) => {
  await page.goto("/titles/1001");
  for (const size of [{ width: 375, height: 740 }, { width: 740, height: 375 }]) {
    await page.setViewportSize(size);
    await shots(page).getByRole("button").first().click();
    await expect(viewer(page).locator("img")).toBeInViewport({ ratio: 1 });
    await expect(viewer(page).getByRole("button", { name: "Next" })).toBeInViewport({ ratio: 1 });
    await viewer(page).getByRole("button", { name: "Close" }).click();
  }

  await page.goto("/titles/1012");
  await shots(page).getByRole("button", { name: "Screenshot 1 of 1" }).click();
  await expect(viewer(page).getByRole("button")).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await expect(viewer(page)).toHaveAccessibleName("Screenshot 1 of 1");
});

test("screenshots hold their space while loading, wait until near the screen, and leave no broken picture", async ({ page }) => {
  const asked: string[] = [];
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/shots/*.svg", async (route) => {
    asked.push(route.request().url());
    await held;
    if (route.request().url().endsWith("/1.svg")) return route.fulfill({ status: 404 });
    await route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"/>',
    });
  });
  await page.route("**/api/igdb/titles/1001", async (route) => {
    const title = await (await route.fetch()).json();
    // Long enough to put the screenshots far below the screen.
    const developers = Array.from({ length: 3000 }, (_, i) => `Studio ${i}`);
    await route.fulfill({ json: { ...title, developers, screenshots: ["/shots/1.svg", "/shots/2.svg"] } });
  });

  await page.setViewportSize({ width: 700, height: 740 });
  await page.goto("/titles/1001");
  await expect(allPlayers(page)).toContainText(/Rating|No player/);
  await expect(shots(page).getByRole("button")).toHaveCount(2);
  expect(asked).toEqual([]);

  await shots(page).scrollIntoViewIfNeeded();
  await expect.poll(() => asked.length).toBe(2);
  const top = () => allPlayers(page).evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const before = await top();
  answer();
  await expect(shots(page).locator("img")).toHaveCount(1);
  await expect.poll(() => shots(page).locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(400);
  expect(await top()).toBe(before);

  await shots(page).getByRole("button", { name: "Screenshot 1 of 2" }).click();
  await expect(viewer(page).getByRole("alert")).toHaveText("This screenshot couldn't be loaded.");
  await expect(viewer(page).locator("img")).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(viewer(page).locator("img")).toBeVisible();
  await expect(viewer(page).getByRole("alert")).toHaveCount(0);
});

const similar = (page: Page) => page.getByRole("region", { name: "Similar titles" });
/** What the fake Catalog lists for 1012, best rated first, with the one nobody has rated last. */
const SIMILAR = ["Glass Orchard", "Tidewalker", "Paper Comet", "Quiet Harbour", "Low Ebb", "Backlog Game"];

test("shows similar titles last, the same ones whatever is in the Collection, without their rating", async ({ page }) => {
  await page.goto("/titles/1012");
  const links = similar(page).getByRole("link");
  await expect(links).toHaveText(SIMILAR.map((title) => new RegExp(`${title}$`)));
  const before = await similar(page).innerText();

  await page.goto("/");
  await addGameWithStatus(page, "Backlog Game", "complete");
  for (const [width, perRow] of [[375, 3], [700, 3], [1024, 3], [1280, 6]]) {
    await page.setViewportSize({ width, height: 740 });
    await page.goto("/titles/1012");
    await expect(links).toHaveCount(6);
    expect(await similar(page).innerText()).toBe(before);
    const boxes = await links.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
    expect(boxes.filter(({ y }) => y === boxes[0].y)).toHaveLength(perRow);
    expect(await overflow(page)).toBe(0);
    await expect(allPlayers(page)).toContainText(/Rating|No player/);
    await expectStacked(width < 1024 ? allPlayers(page) : shots(page), similar(page));
  }
});

test("a similar title opens its page from the top with nothing left of the last, and Back returns", async ({ page }) => {
  await addGameWithStatus(page, "Stats Refresh Game", "playing");
  await seedGames(page, 9);
  await page.setViewportSize({ width: 375, height: 740 });
  const view = "/?status=playing&sort=title-asc";
  await page.goto(view);
  await cover(page, "Stats Refresh Game").scrollIntoViewIfNeeded();
  const scrolled = await page.evaluate(() => window.scrollY);
  expect(scrolled).toBeGreaterThan(100);
  await cover(page, "Stats Refresh Game").click();
  // Held, so its answer can't be what clears the last title's row.
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/api/igdb/titles/1002/similar", async (route) => {
    await held;
    await route.continue();
  });

  const link = similar(page).getByRole("link", { name: "Backlog Game" });
  await link.focus();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  await page.keyboard.press("Enter");
  await expect(heading(page, "Backlog Game")).toBeVisible();
  expect(path(page)).toBe("/titles/1002");
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(main(page)).toBeFocused();
  await expect(page.getByRole("region", { name: "All players" })).toBeVisible();
  await expect(similar(page)).toHaveCount(0);
  await expect(shots(page)).toHaveCount(0);
  answer();

  await page.goBack();
  await expect(heading(page, "Stats Refresh Game")).toBeVisible();
  await expect(similar(page).getByRole("link")).toHaveCount(6);
  await link.click();
  await expect(heading(page, "Backlog Game")).toBeVisible();
  await page.getByRole("link", { name: "Back to Collection" }).click();
  await expect(cover(page, "Stats Refresh Game")).toBeVisible();
  expect(path(page)).toBe(view);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrolled);
});

test("the page doesn't wait for similar titles, and leaves them out when they fail or come too late", async ({ page }) => {
  let asked = 0;
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  let titleAnswered = false;
  await page.route("**/api/igdb/titles/1012", async (route) => {
    const response = await route.fetch();
    titleAnswered = true;
    await route.fulfill({ response });
  });
  await page.route("**/api/igdb/titles/1012/similar", async (route) => {
    // The Catalog takes few requests a second, so the title itself goes first.
    expect(titleAnswered).toBe(true);
    asked++;
    await held;
    await route.continue();
  });
  await page.goto("/titles/1012");
  await expect(heading(page, "Stats Refresh Game")).toBeVisible();
  await expect(page.getByRole("region", { name: "All players" })).toContainText(/Ratings|No player/);
  await expect.poll(() => asked).toBe(1);
  await expect(similar(page)).toHaveCount(0);

  // Answered once another title's page is open.
  await openAddGameModal(page);
  await page.getByRole("searchbox", { name: "Search for a game to add" }).fill("Vault Bottom Pick");
  await page.getByRole("dialog").getByRole("link", { name: "Vault Bottom Pick" }).click();
  await expect(heading(page, "Vault Bottom Pick")).toBeVisible();
  const late = page.waitForResponse("**/api/igdb/titles/1012/similar");
  answer();
  await (await late).finished();
  // Time to show it, were it taken.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await expect(similar(page)).toHaveCount(0);

  await page.route("**/api/igdb/titles/*/similar", (route) =>
    route.fulfill({ status: 502, json: { error: "The Catalog isn't answering right now." } })
  );
  const failed = page.waitForResponse("**/api/igdb/titles/1001/similar");
  await page.goto("/titles/1001");
  await (await failed).finished();
  await expect(heading(page)).toBeVisible();
  await expect(shots(page).getByRole("button")).toHaveCount(6);
  await expect(similar(page)).toHaveCount(0);
  await expect(main(page).getByRole("alert")).toHaveCount(0);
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

for (const layout of ["grid", "list"]) {
  test(`Edit and Remove in the ${layout} hide again after going back, unless the keyboard is in use`, async ({ page }) => {
    await page.evaluate((saved) => localStorage.setItem("vaulted_layout", saved), layout);
    await seedGames(page, 1);
    await page.reload();
    const shown = (name: string) =>
      page.getByRole("button", { name: `${name} Game 01` }).evaluate((el) => getComputedStyle(el.closest(".reveal-on-hover")!).opacity);
    const back = {
      link: () => page.getByRole("link", { name: "Back to Collection" }).click(),
      browser: () => page.goBack(),
    };
    for (const goBack of Object.values(back)) {
      await cover(page, "Game 01").click();
      await expect(heading(page, "Game 01")).toBeVisible();
      await goBack();
      await expect(cover(page, "Game 01")).toBeFocused();
      await page.mouse.move(0, 0);
      for (const name of ["Edit", "Remove"]) await expect.poll(() => shown(name)).toBe("0");
    }

    await cover(page, "Game 01").press("Enter");
    await expect(heading(page, "Game 01")).toBeVisible();
    await page.goBack();
    await expect(cover(page, "Game 01")).toBeFocused();
    for (const name of ["Edit", "Remove"]) await expect.poll(() => shown(name)).toBe("1");
  });
}

test("a cover opens in a new tab when asked to", async ({ page, context }) => {
  await seedGames(page, 1);
  await page.reload();
  const opened = context.waitForEvent("page");
  await cover(page, "Game 01").click({ modifiers: ["ControlOrMeta"] });
  await expect(heading(await opened, "Game 01")).toBeVisible();
  expect(path(page)).toBe("/");
});

test("the page of a title in the Collection has no Edit, and shows nothing of the player's own", async ({ page }) => {
  await addGameWithStatus(page, TITLE, "backlog");
  await cover(page, TITLE).click();
  await expect(heading(page)).toBeVisible();
  await expect(own(page)).toHaveCount(0);
  await expect(main(page).getByRole("button", { name: /^Edit/ })).toHaveCount(0);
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
  await expect(own(page)).toHaveCount(0);
  await expect(main(page)).toBeFocused();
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
  await expect(own(page)).toHaveCount(0);
  expect(path(page)).toBe("/titles/1002");
});

test("says when a title can't be added, or is already there from another tab", async ({ page }) => {
  // The Collection loads a moment after the page, and would find the Game added below before it is clicked.
  await page.goto("/titles/1001", { waitUntil: "networkidle" });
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
  await expect(own(page)).toHaveCount(0);
});

test("a removed Game's page says so during Undo, and it can be added again after", async ({ page }) => {
  await addGameWithStatus(page, TITLE, "playing");
  await cover(page, TITLE).click();
  await expect(heading(page)).toBeVisible();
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

test("says when the Catalog can't be reached, and still shows what the Collection keeps of a Game", async ({ page }) => {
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
  await expect(underName(page)).toHaveText("2024");
  await expect(fact(page, "Developers?")).toHaveCount(0);
  await expect(main(page).getByText("A lighthouse keeper")).toHaveCount(0);

  down = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(fact(page, "Publisher")).toHaveText("Test Publisher");
  await expect(underName(page)).toHaveText("March 1, 2024");
  await expect(main(page).getByText("A lighthouse keeper")).toBeVisible();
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

test("fits a 375px screen, with Add right under the cover, title and summary", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/titles/1012");
  await expect(addButton(page)).toBeInViewport({ ratio: 1 });

  // A long summary pushes the button down, but leaves the choices above it in view.
  await page.goto("/titles/1001");
  await expect(main(page).getByRole("button", { name: "Show more" })).toBeVisible();
  await expect(own(page).getByRole("button", { name: "Dropped", exact: true })).toBeInViewport({ ratio: 1 });
  expect(await overflow(page)).toBe(0);
  const top = async (locator: ReturnType<typeof own>) => (await locator.boundingBox())!.y;
  expect(await top(heading(page))).toBeLessThan(await top(own(page)));
  expect(await top(own(page))).toBeLessThan(await top(fact(page, "Developers")));
  expect(await top(fact(page, "Developers"))).toBeLessThan(await top(fact(page, "Publisher")));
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
  await expect(heading(page)).toBeVisible();
  await page.keyboard.press("a");
  await expect(page.getByRole("dialog", { name: "Add Game" })).toBeVisible();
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
    await expect(heading(page)).toBeVisible();
    // By its shortcut, so there is no button for focus to go back to.
    await page.keyboard.press("a");
    await expect(page.getByRole("dialog", { name: "Add Game" })).toBeVisible();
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
  const details = { igdbId, title: "Shared Game", coverUrl: null, releaseYear: null, genres: [], platforms: [], developers: [], publishers: [], summary: null, screenshots: [] };
  await page.route(`**/api/igdb/titles/${igdbId}`, (route) => route.fulfill({ json: details }));
  const total = (label: string) =>
    allPlayers(page).getByRole("term").filter({ hasText: new RegExp(`^${label}$`) }).locator("xpath=following-sibling::dd[1]");

  await page.goto(`/titles/${igdbId}`);
  await expect(allPlayers(page)).toContainText("No player has this title yet.");
  await expect(allPlayers(page).getByRole("term")).toHaveCount(0);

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
  await expect(allPlayers(page)).toContainText("Not enough Ratings for an average yet: 2 so far.");

  await page.getByRole("link", { name: "Back to Collection" }).click();
  const edit = page.getByRole("button", { name: "Edit Shared Game" });
  await edit.click();
  await page.getByRole("dialog").getByRole("radio", { name: "Rating 5 of 10" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await cover(page, "Shared Game").click();
  await expect(allPlayers(page)).toContainText("Average Rating 7.3 out of 10, from 3 Ratings");

  // Saved from a dialog left open by Forward, and the Collection can't be loaded again after it.
  await page.goBack();
  await expect(edit).toBeAttached();
  await page.route("**/api/games?*", (route) => route.fulfill({ status: 500, json: { error: "The shelf fell over." } }));
  await edit.click();
  await page.goForward();
  await expect(allPlayers(page)).toContainText("from 3 Ratings");
  await page.getByRole("dialog").getByRole("radio", { name: "Not rated" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();
  await expect(allPlayers(page)).toContainText("Not enough Ratings for an average yet: 2 so far.");

  await page.setViewportSize({ width: 375, height: 740 });
  expect(await overflow(page)).toBe(0);
});

test("says when the totals can't be loaded, and gets them on another try", async ({ page }) => {
  let down = true;
  await page.route("**/api/games/title/*/totals", (route) =>
    down ? route.fulfill({ status: 500, json: { error: "The shelf fell over." } }) : route.fallback()
  );
  await page.goto("/titles/1001");
  await expect(allPlayers(page).getByRole("alert")).toHaveText("The shelf fell over.");
  await expect(addButton(page)).toBeVisible();

  down = false;
  await allPlayers(page).getByRole("button", { name: "Try again" }).click();
  await expect(allPlayers(page)).toBeVisible();
  await expect(allPlayers(page).getByRole("alert")).toHaveCount(0);
});
