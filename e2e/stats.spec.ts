import { test, expect, type Page } from "@playwright/test";
import {
  addGameWithStatus,
  editGame,
  expectAddedInPalette,
  expectStatsShape,
  finishAddingGames,
  loginAccount,
  openUserMenu,
  openStats,
  registerAccount,
  seedGames,
  statCardValue,
  statusTab,
  uniqueUsername,
} from "./helpers";

/** Adds these Games through the API after the `existing` ones, rating those that have a Rating. */
async function seed(page: Page, games: { platforms?: object[]; genres?: object[]; releaseYear?: number; rating?: number }[], existing = 0) {
  const token = await page.evaluate(() => localStorage.getItem("vaulted_token"));
  const headers = { Authorization: `Bearer ${token}` };
  for (const [index, { rating, ...lists }] of games.entries()) {
    const added = await page.request.post("/api/games", {
      headers,
      data: { igdbId: 700_000 + existing + index, title: `Game ${existing + index + 1}`, status: "backlog", ...lists },
    });
    expect(added.ok(), await added.text()).toBeTruthy();
    if (rating === undefined) continue;
    const { _id } = await added.json();
    const rated = await page.request.patch(`/api/games/${_id}`, { headers, data: { rating } });
    expect(rated.ok(), await rated.text()).toBeTruthy();
  }
}

const main = (page: Page) => page.locator("main");
const statsLink = (page: Page) => page.getByRole("banner").getByRole("link", { name: "Stats", exact: true });
const path = (page: Page) => {
  const { pathname, search } = new URL(page.url());
  return pathname + search;
};

function breakdown(page: Page, name: "Platform" | "Genre") {
  return main(page).getByRole("table", { name: `${name}s` });
}

/** Each row of a breakdown as [name, count, average]. */
async function expectRows(page: Page, name: "Platform" | "Genre", rows: string[][]) {
  await expect
    .poll(() =>
      breakdown(page, name)
        .locator("tbody tr")
        .evaluateAll((all) => all.map((row) => [...row.children].map((cell) => cell.textContent)))
    )
    .toEqual(rows);
}

test.describe("Stats", () => {
  test.describe.configure({ timeout: 60_000 });
  test("an empty Collection offers to add a Game, then counts it", async ({ page }) => {
    const username = uniqueUsername("stats_empty");

    await page.goto("/");
    await registerAccount(page, username);

    const apiStats = await openStats(page);
    expectStatsShape(apiStats);

    expect(apiStats.totalGames).toBe(0);
    expect(apiStats.ratedCount).toBe(0);
    expect(apiStats.averageRating).toBeNull();
    expect(apiStats.topRated).toBeNull();
    expect(apiStats.bottomRated).toBeNull();

    await expect(main(page).getByRole("heading", { name: "No Stats yet" })).toBeVisible();
    await expect(main(page).getByRole("term")).toHaveCount(0);

    await main(page).getByRole("button", { name: "Add your first Game" }).click();
    await page.getByRole("searchbox", { name: "Search for a game to add" }).fill("Stats Playing Game");
    await page.getByRole("button", { name: "Add Stats Playing Game to collection" }).click();
    await expectAddedInPalette(page, "Stats Playing Game");
    await finishAddingGames(page);
    await expect(statCardValue(page, "Total Games")).toHaveText("1");
    await expect(main(page)).toBeFocused();
    expect(new URL(page.url()).pathname).toBe("/stats");
  });

  test("breaks Games down by Platform and Genre, with Rating averages and Not set", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("stats_break"));
    const pc = { id: 6, name: "PC (Microsoft Windows)" };
    const nintendoSwitch = { id: 130, name: "Nintendo Switch" };
    const puzzle = { id: 9, name: "Puzzle" };
    const adventure = { id: 31, name: "Adventure" };
    await seed(page, [
      { platforms: [pc], genres: [puzzle, adventure], rating: 0 },
      { platforms: [pc], genres: [adventure], rating: 7 },
      { platforms: [pc], genres: [adventure] },
      { platforms: [nintendoSwitch] },
      { platforms: [pc, nintendoSwitch], rating: 9 },
      {},
    ]);

    await openStats(page);

    await expectRows(page, "Platform", [
      ["PC (Microsoft Windows)", "3", "3.5 / 10"],
      ["Nintendo Switch", "1", ""],
      ["Not set", "2", "9.0 / 10"],
    ]);
    await expectRows(page, "Genre", [
      ["Adventure", "3", "3.5 / 10"],
      ["Puzzle", "1", "0.0 / 10"],
      ["Not set", "3", "9.0 / 10"],
    ]);
    await expect(breakdown(page, "Genre")).toHaveAccessibleDescription(/several Genres counts once in each/);
    await expect(main(page).getByRole("button", { name: /^Show/ })).toHaveCount(0);
  });

  test("orders Genres and Platforms by most Games or highest average Rating, those with few Ratings last", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("stats_order"));
    const pc = { id: 6, name: "PC" };
    const nintendoSwitch = { id: 130, name: "Nintendo Switch" };
    const games = (id: number, name: string, ratings: (number | undefined)[], platforms: object[] = []) =>
      ratings.map((rating) => ({ genres: [{ id, name }], platforms, rating }));
    await seed(page, [
      ...games(10, "Racing", [9, 9, undefined, undefined, undefined], [pc]),
      ...games(31, "Adventure", [5, 5, 5, undefined]),
      ...games(9, "Puzzle", [9, 8, 9], [nintendoSwitch]),
      ...games(14, "Sport", [0, 0, 0]),
      ...games(33, "Arcade", [3]),
      ...games(32, "Indie", [10]),
      { rating: 10 },
    ]);
    await openStats(page);
    const orderBy = (name: string) => main(page).getByRole("combobox", { name: `Order ${name}s by` });

    const racing = ["Racing", "5", "9.0 / 10"];
    const adventure = ["Adventure", "4", "5.0 / 10"];
    const puzzle = ["Puzzle", "3", "8.7 / 10"];
    const sport = ["Sport", "3", "0.0 / 10"];
    const arcade = ["Arcade", "1", "3.0 / 10"];
    const indie = ["Indie", "1", "10.0 / 10"];
    const notSet = ["Not set", "1", "10.0 / 10"];
    await expectRows(page, "Genre", [racing, adventure, puzzle, sport, arcade, notSet]);
    const barWidth = (name: string) =>
      breakdown(page, "Genre")
        .getByRole("row", { name })
        .locator("[aria-hidden] > div")
        .evaluate((el) => el.getBoundingClientRect().width);
    expect((await barWidth("Adventure")) / (await barWidth("Racing"))).toBeCloseTo(4 / 5, 1);
    await expect(breakdown(page, "Genre").getByText("0.0 / 10", { exact: true })).toHaveCSS("background-color", "rgb(127, 29, 29)");

    await orderBy("Genre").selectOption("Highest average Rating");
    await expectRows(page, "Genre", [puzzle, adventure, sport, indie, racing, notSet]);
    await expect(breakdown(page, "Genre")).toHaveAccessibleDescription(/fewer than 3 rated Games come last/);
    await main(page).getByRole("button", { name: "Show all 6 Genres" }).click();
    await expectRows(page, "Genre", [puzzle, adventure, sport, indie, racing, arcade, notSet]);

    const onPc = ["PC", "5", "9.0 / 10"];
    const onSwitch = ["Nintendo Switch", "3", "8.7 / 10"];
    const noPlatform = ["Not set", "10", "4.2 / 10"];
    await expectRows(page, "Platform", [onPc, onSwitch, noPlatform]);
    await orderBy("Platform").selectOption("Highest average Rating");
    await expectRows(page, "Platform", [onSwitch, onPc, noPlatform]);

    await orderBy("Genre").selectOption("Most Games");
    await expectRows(page, "Genre", [racing, adventure, puzzle, sport, arcade, indie, notSet]);
  });

  test("shows the top five Genres and the rest on request, by keyboard at 375px", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 740 });
    await page.goto("/");
    await registerAccount(page, uniqueUsername("stats_long"));
    const genre = (n: number) => ({ id: n, name: n === 1 ? "Hack and slash/Beat 'em up" : `Genre ${n}` });
    // Genre 1 is on seven Games, Genre 2 on six, and so on.
    const games = Array.from({ length: 7 }, (_, i) => ({
      genres: Array.from({ length: 7 - i }, (_, n) => genre(n + 1)),
      rating: 10,
    }));
    await seed(page, [...games, {}]);
    await openStats(page);

    const row = (n: number) => [genre(n).name, String(8 - n), "10.0 / 10"];
    const top = [1, 2, 3, 4, 5].map(row);
    const notSet = ["Not set", "1", ""];
    await expectRows(page, "Genre", [...top, notSet]);

    const showAll = main(page).getByRole("button", { name: "Show all 7 Genres" });
    await main(page).getByRole("link", { name: "Back to Collection" }).focus();
    await page.keyboard.press("Tab");
    await expect(main(page).getByRole("combobox", { name: "Order Genres by" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(showAll).toBeFocused();
    await page.keyboard.press("Enter");
    await expectRows(page, "Genre", [...top, row(6), row(7), notSet]);

    const box = (await breakdown(page, "Genre").boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

    const showFewer = main(page).getByRole("button", { name: "Show fewer Genres" });
    await expect(showFewer).toBeFocused();
    expect(await showFewer.evaluate((el) => (el as HTMLElement).offsetHeight)).toBeGreaterThanOrEqual(44);
    await page.keyboard.press("Enter");
    await expectRows(page, "Genre", [...top, notSet]);
  });

  test("counts Games by release decade, and says how many have no release year, at 375px", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 740 });
    await page.goto("/");
    await registerAccount(page, uniqueUsername("stats_decade"));
    await seed(page, [{}]);
    await openStats(page);
    const section = main(page).getByRole("region", { name: "Release decades" });
    const decades = section.getByRole("term");
    await expect(section).toContainText("1 Game has no release year, so it isn't counted.");
    await expect(decades).toHaveCount(0);

    await seed(page, [{ releaseYear: 1958 }, { releaseYear: 1998 }, { releaseYear: 2020 }, { releaseYear: 2029 }, {}], 1);
    await page.reload();
    await expect(decades.locator("span:not([aria-hidden])")).toHaveText(
      ["1950s", "1960s", "1970s", "1980s", "1990s", "2000s", "2010s", "2020s"]
    );
    await expect(decades.locator("xpath=following-sibling::dd[1]")).toHaveText(["1", "0", "0", "0", "1", "0", "0", "2"]);
    await expect(section).toContainText("2 Games have no release year, so they aren't counted.");
    const clipped = await decades.evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth).length);
    expect(clipped).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });

  test("counts games by status", async ({ page }) => {
    const username = uniqueUsername("stats_status");

    await page.goto("/");
    await registerAccount(page, username);

    await addGameWithStatus(page, "Stats Playing Game", "playing");
    await addGameWithStatus(page, "Stats Complete Game", "complete");
    await addGameWithStatus(page, "Stats Backlog Game", "backlog");
    await addGameWithStatus(page, "Stats Dropped Game", "dropped");

    const apiStats = await openStats(page);
    expectStatsShape(apiStats);

    expect(apiStats.totalGames).toBe(4);
    expect(apiStats.byStatus.playing).toBe(1);
    expect(apiStats.byStatus.complete).toBe(1);
    expect(apiStats.byStatus.backlog).toBe(1);
    expect(apiStats.byStatus.dropped).toBe(1);

    await expect(statCardValue(page, "Total Games")).toHaveText("4");
    await expect(statCardValue(page, "Playing")).toHaveText("1");
    await expect(statCardValue(page, "Complete")).toHaveText("1");
    await expect(statCardValue(page, "Backlog")).toHaveText("1");
    await expect(statCardValue(page, "Dropped")).toHaveText("1");
    await expect(statCardValue(page, "Completion rate")).toHaveText("50%");
    await expect(main(page).getByText("Complete out of Complete and Dropped", { exact: true })).toBeVisible();
    await expect(statCardValue(page, "Finished this year")).toHaveText("0");
  });

  test("shows a dash until a Game is Complete or Dropped, and splits one bar by Status, at 375px", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("stats_split"));
    await seedGames(page, 4);
    await page.reload();
    await openStats(page);
    await expect(statCardValue(page, "Completion rate")).toHaveText("—");
    const segments = main(page)
      .getByRole("region", { name: "Your Collection" })
      .locator("div[aria-hidden] > div");
    await expect(segments).toHaveCount(1);

    await page.getByRole("link", { name: "Back to Collection" }).click();
    await editGame(page, "Game 01", { status: "complete" });
    await page.setViewportSize({ width: 375, height: 740 });
    await openStats(page);
    await expect(statCardValue(page, "Completion rate")).toHaveText("100%");
    await expect(statCardValue(page, "Finished this year")).toHaveText("1");
    await expect(statCardValue(page, "Dropped")).toHaveText("0");
    await expect(segments).toHaveCount(2);
    await expect(segments.nth(0)).toHaveCSS("background-color", "rgb(79, 140, 255)");
    await expect(segments.nth(1)).toHaveCSS("background-color", "rgb(63, 191, 127)");
    const [playing, complete] = await segments.evaluateAll((all) => all.map((el) => el.getBoundingClientRect().width));
    expect(playing / complete).toBeCloseTo(3, 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });

  test("shows average rating, top rated, and bottom rated games", async ({ page }) => {
    const username = uniqueUsername("stats_rating");

    await page.goto("/");
    await registerAccount(page, username);

    await addGameWithStatus(page, "Stats Rated Alpha", "playing");
    await addGameWithStatus(page, "Stats Rated Beta", "complete");

    await editGame(page, "Stats Rated Alpha", { rating: 8 });
    await editGame(page, "Stats Rated Beta", { rating: 6 });

    const apiStats = await openStats(page);
    expectStatsShape(apiStats);

    expect(apiStats.totalGames).toBe(2);
    expect(apiStats.ratedCount).toBe(2);
    expect(apiStats.unratedCount).toBe(0);
    expect(apiStats.averageRating).toBe(7);
    expect(apiStats.topRated).toEqual({ title: "Stats Rated Alpha", rating: 8 });
    expect(apiStats.bottomRated).toEqual({ title: "Stats Rated Beta", rating: 6 });

    await expect(statCardValue(page, "Total Games")).toHaveText("2");
    await expect(statCardValue(page, "Average Rating")).toHaveText("7.0 / 10");
    await expect(main(page).getByText("Top Rated", { exact: true })).toBeVisible();
    await expect(main(page).getByText("Bottom Rated", { exact: true })).toBeVisible();
    await expect(main(page).getByText("Stats Rated Alpha")).toBeVisible();
    await expect(main(page).getByText("Stats Rated Beta")).toBeVisible();
    await expect(main(page).getByText("8 / 10")).toBeVisible();
    await expect(main(page).getByText("6 / 10")).toBeVisible();
  });

  test("shows bottom rated when only one game is rated", async ({ page }) => {
    const username = uniqueUsername("stats_bottom");

    await page.goto("/");
    await registerAccount(page, username);

    await addGameWithStatus(page, "Vault Bottom Pick", "playing");
    await editGame(page, "Vault Bottom Pick", { rating: 4 });

    const apiStats = await openStats(page);
    expectStatsShape(apiStats);

    expect(apiStats.ratedCount).toBe(1);
    expect(apiStats.topRated).toEqual({ title: "Vault Bottom Pick", rating: 4 });
    expect(apiStats.bottomRated).toEqual({ title: "Vault Bottom Pick", rating: 4 });

    await expect(main(page).getByText("Bottom Rated", { exact: true })).toBeVisible();
    const bottomCard = main(page)
      .getByText("Bottom Rated", { exact: true })
      .locator("xpath=following-sibling::dd[1]");
    await expect(bottomCard.getByText("Vault Bottom Pick")).toBeVisible();
    await expect(bottomCard.getByText("4 / 10")).toBeVisible();
  });

  test("shows how Ratings are spread, with a Rating of 0 and Games that are not rated", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 740 });
    await page.goto("/");
    await registerAccount(page, uniqueUsername("stats_spread"));
    await seed(page, [{ rating: 0 }, { rating: 7 }, { rating: 7 }, { rating: 10 }, {}]);
    await openStats(page);

    const section = main(page).getByRole("region", { name: "Your Ratings" });
    const columns = section.getByRole("term").filter({ hasText: /^Rating \d+$/ });
    await expect(section).toContainText("Rate at least 5 Games to see how your Ratings are spread. You've rated 4 so far.");
    await expect(section).toContainText("1 Game is not rated, so it isn't counted.");
    await expect(columns).toHaveCount(0);
    await expect(section.getByText("Bottom Rated", { exact: true })).toBeVisible();

    await seed(page, [{ rating: 7 }], 5);
    await page.reload();

    await expect(columns).toHaveText(Array.from({ length: 11 }, (_, rating) => `Rating ${rating}`));
    await expect(columns.locator("xpath=following-sibling::dd[1]")).toHaveText(
      ["1", "0", "0", "0", "0", "0", "0", "3", "0", "0", "1"]
    );
    await expect(section).toContainText("6.2 / 10 on average, from 5 rated Games");
    await expect(section).toContainText("1 Game is not rated, so it isn't counted.");
    const fill = (rating: number) =>
      columns.nth(rating).locator("span").last().evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(await fill(0)).toBe("rgb(127, 29, 29)");
    expect(await fill(10)).toBe("rgb(20, 83, 45)");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });

  test.describe("Added and finished, and Waiting longest", () => {
    // Ten hours behind UTC, so a month begins there at 10:00 UTC.
    test.use({ timezoneId: "Pacific/Honolulu" });
    const section = (page: Page) => main(page).getByRole("region", { name: "Added and finished" });
    const waitingLongest = (page: Page) => main(page).getByRole("region", { name: "Waiting longest" });

    async function importGames(page: Page, games: object[]) {
      const token = await page.evaluate(() => localStorage.getItem("vaulted_token"));
      const response = await page.request.post("/api/games/import", {
        headers: { Authorization: `Bearer ${token}` },
        data: { games: games.map((game, i) => ({ igdbId: 1001 + i, status: "backlog", ...game })) },
      });
      expect((await response.json()).map(({ outcome }: { outcome: string }) => outcome)).toEqual(games.map(() => "added"));
    }

    test("compares Games added and finished by month, where the player is, at 375px", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 740 });
      await page.goto("/");
      await registerAccount(page, uniqueUsername("stats_months"));
      const months = await page.evaluate(() =>
        Array.from({ length: 12 }, (_, i) => {
          const now = new Date();
          const first = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
          return {
            name: first.toLocaleString("en-US", { month: "long", year: "numeric" }),
            day: first.toLocaleDateString("sv-SE"),
            begins: first.getTime(),
          };
        })
      );
      const lastMinute = new Date(months[11].begins - 60_000).toISOString();
      const firstMinute = new Date(months[11].begins).toISOString();
      await importGames(page, [
        { addedAt: lastMinute },
        { addedAt: firstMinute },
        { addedAt: firstMinute, status: "complete", finishedOn: months[0].day },
        { addedAt: "2015-01-01T00:00:00.000Z", status: "complete" },
        { addedAt: "2015-01-01T00:00:00.000Z", status: "dropped", finishedOn: months[11].day },
      ]);
      await openStats(page);

      await expect(section(page)).toContainText("Added 3, finished 1 in the last 12 months");
      await expect(section(page)).toContainText("1 Complete Game has no Finished date, so it isn't counted as finished.");
      const table = section(page).getByRole("table", { name: "Games added and finished by month" });
      await expect(table).toBeHidden();
      await section(page).getByText("Show the numbers as a table").click();
      const expected = months.map(({ name }) => [name, "0", "0"]);
      expected[0][2] = "1";
      expected[10][1] = "1";
      expected[11][1] = "2";
      await expect(table.locator("tbody tr")).toHaveText(expected.map((row) => row.join("")));

      const labels = await Promise.all(
        ["Added", "Finished"].map(async (name) => (await section(page).locator("span").getByText(name, { exact: true }).boundingBox())!)
      );
      expect(labels[1].y).toBeGreaterThanOrEqual(labels[0].y + labels[0].height);
      const dashes = await section(page).locator("polyline").evaluateAll((all) => all.map((el) => getComputedStyle(el).strokeDasharray));
      expect(new Set(dashes).size).toBe(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    });

    test("says so when nothing was added or finished in 12 months", async ({ page }) => {
      await page.goto("/");
      await registerAccount(page, uniqueUsername("stats_quiet"));
      await importGames(page, [{ addedAt: "2015-01-01T00:00:00.000Z", status: "complete", finishedOn: "2015-02-01" }]);
      await openStats(page);
      await expect(section(page)).toContainText("Nothing added or finished in the last 12 months");
      await expect(section(page).locator("svg")).toHaveCount(0);
      await expect(section(page).getByText("no Finished date")).toHaveCount(0);
      await expect(waitingLongest(page)).toContainText("Your Backlog is empty");
    });

    test("shows the three Games waiting longest, without one in its Undo window", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 740 });
      await page.goto("/");
      await registerAccount(page, uniqueUsername("stats_waiting"));
      const addedAt = await page.evaluate(() =>
        [2, 8, 5, 14].map((months) => {
          const now = new Date();
          return new Date(now.getFullYear(), now.getMonth() - months, 1).toISOString();
        })
      );
      await importGames(page, addedAt.map((added) => ({ addedAt: added })));
      await page.reload();
      const waiting = waitingLongest(page).getByRole("listitem");

      await openStats(page);
      await expect(waiting).toHaveText(["Stats Complete Game1 year", "Backlog Game8 months", "Stats Playing Game5 months"]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

      await page.getByRole("link", { name: "Back to Collection" }).click();
      await page.getByRole("button", { name: "Remove Stats Complete Game" }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click();
      // Keeps the pointer on the toast, so its Undo window stays open.
      await page.getByRole("status").locator("div").filter({ hasText: "Removed Stats Complete Game." }).last().hover();
      await statsLink(page).press("Enter");
      await expect(waiting).toHaveText(["Backlog Game8 months", "Stats Playing Game5 months", "Playwright Test Game2 months"]);
      await page.getByRole("button", { name: "Undo" }).click();
      await expect(waiting.first()).toContainText("Stats Complete Game");

      await waiting.first().getByRole("link").click();
      await expect(page).toHaveURL(/\/titles\/1004$/);
      await expect(main(page).getByRole("heading", { name: "Stats Complete Game" })).toBeVisible();
    });
  });

  test("opens from the header, and Back to Collection returns to the same view and scroll position", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("stats_back"));
    await seedGames(page, 10);
    const view = "/?search=game&status=playing&sort=title-asc";
    await page.goto(view);
    await page.getByRole("link", { name: "Game 10", exact: true }).scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => window.scrollY);
    expect(before).toBeGreaterThan(100);

    // Not Playwright's click, which would scroll up to the header first.
    await statsLink(page).evaluate((link: HTMLElement) => link.click());
    await expect(statCardValue(page, "Total Games")).toHaveText("10");
    expect(path(page)).toBe("/stats");
    await expect(page).toHaveTitle("Stats · Vaulted");
    await expect(main(page)).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.getByRole("group", { name: "Filter by status" })).toHaveCount(0);

    await page.getByRole("link", { name: "Back to Collection" }).click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before);
    expect(path(page)).toBe(view);
    await expect(page).toHaveTitle("Vaulted");
    await expect(main(page)).toBeFocused();

    await page.goForward();
    await expect(statCardValue(page, "Total Games")).toHaveText("10");
    await page.reload();
    await expect(statCardValue(page, "Total Games")).toHaveText("10");
    await page.getByRole("link", { name: "Back to Collection" }).click();
    await expect(page.getByRole("link", { name: "Game 10", exact: true })).toBeVisible();
    expect(path(page)).toBe(view);
  });

  test("opens in a new tab when asked to", async ({ page, context }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("stats_tab"));
    const opened = context.waitForEvent("page");
    await statsLink(page).click({ modifiers: ["ControlOrMeta"] });
    await expect(await opened).toHaveTitle("Stats · Vaulted");
    expect(path(page)).toBe("/");
  });

  test("goes to a Title page and back, and the other way round, keeping the Collection's view", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("stats_title"));
    await seedGames(page, 1);
    await page.goto("/?status=playing");
    await page.getByRole("link", { name: "Game 01", exact: true }).click();
    const title = main(page).getByRole("heading", { level: 2, name: "Game 01" });
    await expect(title).toBeVisible();
    await openStats(page);
    await page.goBack();
    await expect(title).toBeVisible();
    await page.goForward();
    await expect(statCardValue(page, "Total Games")).toHaveText("1");

    await page.keyboard.press("a");
    await page.getByRole("searchbox", { name: "Search for a game to add" }).fill("Backlog Game");
    await page.getByRole("dialog").getByRole("link", { name: "Backlog Game", exact: true }).click();
    await expect(page).toHaveTitle("Backlog Game · Vaulted");
    await expect(main(page)).toBeFocused();
    await page.goBack();
    await expect(statCardValue(page, "Total Games")).toHaveText("1");
    await expect(page).toHaveTitle("Stats · Vaulted");
    await expect(main(page)).toBeFocused();

    await page.getByRole("link", { name: "Back to Collection" }).click();
    await expect(statusTab(page, "Playing")).toHaveAttribute("aria-pressed", "true");
    expect(path(page)).toBe("/?status=playing");
  });

  test("the Status shortcuts do nothing, and A still opens Add Game", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("stats_keys"));
    await openStats(page);
    await page.keyboard.press("5");
    await page.keyboard.press("a");
    await expect(page.getByRole("dialog", { name: "Add Game" })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("link", { name: "Back to Collection" }).click();
    await expect(statusTab(page, "All Games")).toHaveAttribute("aria-pressed", "true");
    expect(path(page)).toBe("/");
  });

  test("asks for a login, then shows Stats", async ({ page }) => {
    const username = uniqueUsername("stats_login");
    await page.goto("/");
    await registerAccount(page, username);
    await seedGames(page, 2);
    await openStats(page);
    await openUserMenu(page, username);
    await page.getByRole("menuitem", { name: "Logout" }).click();
    await expect(page.getByText("Log in to see your Stats")).toBeVisible();
    await expect(main(page).getByRole("term")).toHaveCount(0);

    await page.reload();
    await expect(page.getByText("Log in to see your Stats")).toBeVisible();
    await loginAccount(page, username);
    await expect(statCardValue(page, "Total Games")).toHaveText("2");
    expect(path(page)).toBe("/stats");
  });

  test("shows it is loading, and offers another try when that fails", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("stats_fail"));
    await seedGames(page, 1);
    let down = true;
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    await page.route("**/api/games/stats?*", async (route) => {
      await held;
      await (down ? route.fulfill({ status: 500, json: { error: "The shelf fell over." } }) : route.fallback());
    });
    await page.goto("/stats");
    await expect(page.getByText("Loading Stats…")).toBeAttached();
    answer();
    await expect(main(page).getByRole("alert")).toContainText("The shelf fell over.");

    down = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(statCardValue(page, "Total Games")).toHaveText("1");
    await expect(main(page).getByRole("alert")).toHaveCount(0);
    await expect(main(page)).toBeFocused();
  });

  test("counts a Game whose Add is answered after Add Game closes", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("stats_late"));
    await openStats(page);
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    await page.route("**/api/games", async (route) => {
      if (route.request().method() === "POST") await held;
      await route.fallback();
    });
    await page.keyboard.press("a");
    await page.getByRole("searchbox", { name: "Search for a game to add" }).fill("Stats Playing Game");
    await page.getByRole("button", { name: "Add Stats Playing Game to collection" }).click();
    await finishAddingGames(page);
    answer();
    await expect(page.getByText("Added Stats Playing Game to Playing.")).toBeVisible();
    await expect(statCardValue(page, "Total Games")).toHaveText("1");
  });

  test("includes a change that is saved after the page opens", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("stats_change"));
    await seedGames(page, 1);
    await page.reload();
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    await page.route("**/api/games/*", async (route) => {
      if (route.request().method() === "PATCH") await held;
      await route.fallback();
    });
    await page.getByRole("button", { name: "Change Status of Game 01" }).click();
    await page.getByRole("menuitemradio", { name: "Dropped" }).click();
    await openStats(page);
    await expect(statCardValue(page, "Playing")).toHaveText("1");
    answer();
    await expect(statCardValue(page, "Dropped")).toHaveText("1");
    await expect(statCardValue(page, "Playing")).toHaveText("0");
  });

  const board = [
    ["Your Collection", "Release decades"],
    ["Your Ratings", "Platforms", "Genres"],
    ["Waiting longest", "Your year", "Added and finished"],
  ];

  for (const width of [375, 640, 1023, 1024, 1280]) {
    test(`leads with the total, in ${width < 1024 ? "one column" : "three columns"} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      await page.goto("/");
      await registerAccount(page, uniqueUsername("stats_fit"));
      const token = await page.evaluate(() => localStorage.getItem("vaulted_token"));
      const games = [
        { status: "complete", rating: 10, releaseYear: 1958, startedOn: "2025-01-01", finishedOn: "2025-12-31" },
        { status: "complete", rating: 9, releaseYear: 2020, startedOn: "2025-03-01", finishedOn: "2025-03-02" },
        { status: "complete", rating: 0 },
        { rating: 7 },
        { rating: 7 },
        {},
      ].map((game, i) => ({
        igdbId: 1001 + i,
        status: "backlog",
        platforms: [{ id: 6, name: "PC (Microsoft Windows)" }],
        genres: [{ id: 25, name: "Hack and slash/Beat 'em up" }],
        ...game,
      }));
      const imported = await page.request.post("/api/games/import", { headers: { Authorization: `Bearer ${token}` }, data: { games } });
      expect(imported.ok(), await imported.text()).toBeTruthy();
      await openStats(page);
      await expect(main(page).getByRole("region", { name: "Your year" }).getByRole("term").first()).toBeVisible();

      await expect(statCardValue(page, "Total Games")).toHaveText("6");
      await expect(statCardValue(page, "Total Games")).toHaveCSS("font-size", "44px");
      await expect(main(page).getByRole("heading", { level: 2 })).toHaveText(["Your Collection"]);
      await expect(main(page).getByRole("heading", { level: 3 })).toHaveText(board.flat().slice(1));

      const columns = width < 1024 ? [board.flat()] : board;
      const boxes = await Promise.all(
        columns.map((names) =>
          Promise.all(names.map(async (name) => (await main(page).getByRole("region", { name, exact: true }).boundingBox())!))
        )
      );
      for (const [i, column] of boxes.entries()) {
        expect(column[0].y).toBe(boxes[0][0].y);
        if (i > 0) expect(column[0].x).toBeGreaterThanOrEqual(boxes[i - 1][0].x + boxes[i - 1][0].width);
        for (const [j, box] of column.entries()) {
          expect(box.x).toBe(column[0].x);
          if (j > 0) expect(box.y).toBeGreaterThanOrEqual(column[j - 1].y + column[j - 1].height);
        }
      }

      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const clipped = await main(page)
        .locator("section *:not(.sr-only):not(svg *)")
        .evaluateAll((all) => all.filter((el) => el.clientWidth > 1 && el.scrollWidth > el.clientWidth).map((el) => el.outerHTML.slice(0, 200)));
      expect(clipped).toEqual([]);
      for (const link of await main(page).locator("section").getByRole("link").all()) {
        expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
    });
  }
});
