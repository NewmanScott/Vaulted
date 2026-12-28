import { readFile } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import { addGameWithStatus, openUserMenu, registerAccount, uniqueUsername } from "./helpers";

const dialog = (page: Page) => page.getByRole("dialog", { name: "Import Games" });
const row = (page: Page, number: number) =>
  dialog(page).getByRole("list", { name: "Rows in the file" }).getByRole("listitem").filter({
    has: page.getByRole("heading", { name: new RegExp(`^Row ${number} ·`) }),
  });

async function openImport(page: Page, username: string) {
  await openUserMenu(page, username);
  await page.getByRole("menuitem", { name: "Import CSV" }).click();
  await expect(dialog(page)).toBeVisible();
}

const pick = (page: Page, csv: string | Buffer, name = "games.csv") =>
  dialog(page).getByLabel("CSV file").setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(csv) });

async function expectSummary(page: Page, counts: Record<"Added" | "Skipped" | "Failed", number>) {
  for (const [label, count] of Object.entries(counts)) {
    await expect(
      dialog(page).locator("dl > div").filter({ has: page.getByText(label, { exact: true }) }).locator("dd")
    ).toHaveText(String(count));
  }
}

async function api(page: Page) {
  const token = await page.evaluate(() => localStorage.getItem("vaulted_token"));
  return { Authorization: `Bearer ${token}` };
}

/** Every Game as an export would hold it, without ids and times that differ between accounts. */
async function everyGame(page: Page) {
  const response = await page.request.get("/api/games/all", { headers: await api(page) });
  const games: Record<string, unknown>[] = await response.json();
  return games.map(({ _id, createdAt, updatedAt, ...game }) => game);
}

test.describe("Importing Games", () => {
  let username: string;

  test.beforeEach(async ({ page }) => {
    username = uniqueUsername("import");
    await page.goto("/");
    await registerAccount(page, username);
  });

  test("shows where each row stands, lets the player choose and skip, and saves only on confirming", async ({ page }) => {
    await addGameWithStatus(page, "Stats Playing Game", "dropped");
    const before = await everyGame(page);
    await openImport(page, username);
    await pick(
      page,
      "Title,Notes\nBacklog Game,first\nStats Notes,\nStats Playing Game,changed\nNo Such Game,\nbacklog game,second\nVault Bottom Pick,"
    );

    await expect(row(page, 2)).toContainText("Matched");
    await expect(row(page, 3)).toContainText("Needs a choice");
    await expect(row(page, 4)).toContainText("Already in your Collection");
    await expect(row(page, 5)).toContainText("Not found");
    await expect(row(page, 6)).toContainText("Repeated in the file (same as row 2)");

    await row(page, 3).getByRole("button", { name: /^Choose match/ }).click();
    await row(page, 3).getByRole("button", { name: /Stats Notes Two/ }).click();
    await expect(row(page, 3)).toContainText("Matched");
    await expect(row(page, 3).getByRole("button", { name: /^Change match/ })).toBeFocused();

    await row(page, 5).getByRole("button", { name: /^Choose match/ }).click();
    await row(page, 5).getByRole("searchbox").fill("Stats Dropped");
    await row(page, 5).getByRole("searchbox").press("Enter");
    await row(page, 5).getByRole("button", { name: /Stats Dropped Game/ }).click();
    await row(page, 7).getByRole("button", { name: /^Skip/ }).click();
    await expect(row(page, 7)).toContainText("Skipped");

    expect(await everyGame(page)).toEqual(before);
    await dialog(page).getByRole("button", { name: "Import 3 Games" }).click();
    await expectSummary(page, { Added: 3, Skipped: 3, Failed: 0 });

    const after = await everyGame(page);
    expect(after[0]).toEqual(before[0]);
    expect(after.slice(1).map(({ title, status, notes }) => [title, status, notes])).toEqual([
      ["Backlog Game", "backlog", "first"],
      ["Stats Notes Two", "backlog", ""],
      ["Stats Dropped Game", "backlog", ""],
    ]);
    await dialog(page).getByRole("button", { name: "Done" }).click();
    await page.getByLabel("Filter by status").getByRole("button", { name: "All Games" }).click();
    await expect(page.getByRole("heading", { name: "Stats Notes Two", level: 3 })).toBeVisible();
  });

  test("points out invalid values, and saves the fixed ones without the rest", async ({ page }) => {
    await openImport(page, username);
    await pick(page, "Title,Status,Rating,Started,Notes\nBacklog Game,finished,11,2025-02-30,kept\nVault Bottom Pick,,8,,");

    await expect(row(page, 2)).toContainText("Status “finished” isn't Playing, Complete, Backlog or Dropped.");
    await expect(row(page, 2)).toContainText("Rating “11” isn't a whole number from 0 to 10.");
    await expect(row(page, 2)).toContainText("Started “2025-02-30” isn't a date");
    await row(page, 2).getByRole("combobox", { name: /^Rating/ }).selectOption("10");
    await expect(row(page, 2)).not.toContainText("“11”");
    await dialog(page)
      .getByRole("group", { name: "Status for rows without one" })
      .getByRole("button", { name: "Dropped" })
      .click();

    await dialog(page).getByRole("button", { name: "Import 2 Games" }).click();
    await expectSummary(page, { Added: 2, Skipped: 0, Failed: 0 });
    expect(await everyGame(page)).toMatchObject([
      { title: "Backlog Game", status: "dropped", rating: 10, startedOn: null, notes: "kept" },
      { title: "Vault Bottom Pick", status: "dropped", rating: 8, startedOn: null, finishedOn: null },
    ]);
  });

  test("an export imported into an empty Collection brings back the same Games, and again adds nothing", async ({ page }) => {
    const headers = await api(page);
    const values = [
      ["Playwright Test Game", { rating: 0, notes: '=Pokémon, "great"\r\nsecond line ', platformId: 130, startedOn: "2026-01-02", finishedOn: "2026-02-03" }],
      ["Stats Refresh Game", { notes: "'quoted", platformId: null }],
      ["Backlog Game", { rating: 10, notes: "-1" }],
    ] as const;
    for (const [title, changes] of values) {
      const [found] = await (await page.request.post("/api/igdb/search", { headers, data: { query: title } })).json();
      const added = await page.request.post("/api/games", { headers, data: { ...found, status: "complete" } });
      const saved = await page.request.patch(`/api/games/${(await added.json())._id}`, { headers, data: changes });
      expect(saved.ok(), await saved.text()).toBeTruthy();
    }
    const original = await everyGame(page);
    await openUserMenu(page, username);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("menuitem", { name: "Export CSV" }).click(),
    ]);
    const csv = await readFile(await download.path());

    await page.evaluate(() => localStorage.clear());
    await page.reload();
    const other = uniqueUsername("import");
    await registerAccount(page, other);
    await openImport(page, other);
    await pick(page, csv);
    await dialog(page).getByRole("button", { name: "Import 3 Games" }).click();
    await expectSummary(page, { Added: 3, Skipped: 0, Failed: 0 });
    expect(await everyGame(page)).toEqual(original);

    await dialog(page).getByRole("button", { name: "Done" }).click();
    await openImport(page, other);
    await pick(page, csv);
    await expect(row(page, 2)).toContainText("Already in your Collection");
    await expect(dialog(page).getByRole("button", { name: "Import 0 Games" })).toBeDisabled();
  });

  test("skips a Game added elsewhere during the review", async ({ page }) => {
    await openImport(page, username);
    await pick(page, "Title,Rating\nBacklog Game,1\nVault Bottom Pick,2");
    await expect(row(page, 2)).toContainText("Matched");
    const added = await page.request.post("/api/games", {
      headers: await api(page),
      data: { igdbId: 1002, title: "Backlog Game", status: "playing" },
    });
    expect(added.ok()).toBeTruthy();

    await dialog(page).getByRole("button", { name: "Import 2 Games" }).click();
    await expectSummary(page, { Added: 1, Skipped: 1, Failed: 0 });
    expect((await everyGame(page)).map(({ title, rating }) => [title, rating]).sort()).toEqual([
      ["Backlog Game", null],
      ["Vault Bottom Pick", 2],
    ]);
  });

  test("refuses files it can't read or over a limit, and then takes a good one", async ({ page }) => {
    await openImport(page, username);
    for (const [csv, name, message] of [
      ["{}", "games.json", "isn't a CSV file"],
      ["", "games.csv", "This file is empty."],
      ["Name\nHalo", "games.csv", "no Title column"],
      ["x".repeat(5 * 1024 * 1024 + 1), "games.csv", "over the 5 MB limit"],
      [`Catalog id,Title\n${"1,x\n".repeat(5001)}`, "games.csv", "The limit is 5,000"],
      [`Title\n${"x\n".repeat(501)}`, "games.csv", "The limit is 500"],
    ]) {
      await pick(page, csv, name);
      await expect(dialog(page).getByRole("alert")).toContainText(message);
    }
    await pick(page, "Title\nBacklog Game");
    await expect(row(page, 2)).toContainText("Matched");
  });

  test("matching shows progress and can be cancelled", async ({ page }) => {
    let searches = 0;
    let answer = () => {};
    const answered = new Promise<void>((resolve) => (answer = resolve));
    await page.route("**/api/igdb/search", async (route) => {
      searches++;
      await answered;
      await route.fulfill({ json: [] }).catch(() => {});
    });
    await openImport(page, username);
    await pick(page, `Title\n${Array.from({ length: 20 }, (_, i) => `Title ${i}`).join("\n")}`);
    await expect(dialog(page).getByRole("progressbar", { name: "Matching rows to the Catalog" })).toBeVisible();
    await expect(dialog(page)).toContainText("0 of 20");
    await dialog(page).getByRole("button", { name: "Cancel matching" }).click();
    await expect(dialog(page).getByLabel("CSV file")).toBeVisible();

    answer();
    await page.unrouteAll({ behavior: "wait" });
    expect(searches).toBe(4);
    await expect(dialog(page).getByLabel("CSV file")).toBeVisible();
  });

  test("when the Catalog fails partway, the remaining rows can be tried again", async ({ page }) => {
    await page.route("**/api/igdb/search", (route) =>
      route.request().postDataJSON().query === "Vault Bottom Pick"
        ? route.fulfill({ status: 500, json: { error: "The Catalog is down." } })
        : route.continue()
    );
    await openImport(page, username);
    await pick(page, "Title\nBacklog Game\nVault Bottom Pick");
    await expect(dialog(page).getByRole("alert")).toContainText("1 row not checked yet. The Catalog is down.");
    await expect(row(page, 2)).toContainText("Matched");
    await expect(row(page, 3)).toContainText("Not checked yet");

    // Cancelling the second try goes back to the review with the player's choices kept.
    await row(page, 2).getByRole("button", { name: /^Skip/ }).click();
    await page.unroute("**/api/igdb/search");
    await page.route("**/api/igdb/search", () => {});
    await dialog(page).getByRole("button", { name: "Try again" }).click();
    await dialog(page).getByRole("button", { name: "Cancel matching" }).click();
    await expect(row(page, 2)).toContainText("Skipped");
    await expect(row(page, 3)).toContainText("Not checked yet");

    await page.unroute("**/api/igdb/search");
    await dialog(page).getByRole("button", { name: "Try again" }).click();
    await expect(row(page, 3)).toContainText("Matched");
    await expect(dialog(page).getByRole("alert")).toBeHidden();
  });

  test("a failed save is counted, and the summary says why", async ({ page }) => {
    await page.route("**/api/games/import", (route) => route.fulfill({ status: 500, json: { error: "Saving broke." } }));
    await openImport(page, username);
    await pick(page, "Title\nBacklog Game");
    await dialog(page).getByRole("button", { name: "Import 1 Game" }).click();
    await expectSummary(page, { Added: 0, Skipped: 0, Failed: 1 });
    await expect(dialog(page).getByRole("list", { name: "Failed" })).toContainText("Backlog Game: Saving broke.");
  });

  test("a 5,000-row file is reviewed a page at a time, by state", async ({ page }) => {
    const ids = Array.from({ length: 4999 }, (_, i) => `${100_000 + i},Missing ${i}`);
    await openImport(page, username);
    await pick(page, `Catalog id,Title\n${ids.join("\n")}\n1002,Backlog Game`);
    await expect(dialog(page).getByText("Page 1 of 100")).toBeVisible();
    await expect(dialog(page).getByRole("list", { name: "Rows in the file" }).getByRole("listitem")).toHaveCount(50);

    await dialog(page).getByRole("button", { name: "Next" }).click();
    await expect(row(page, 52)).toBeVisible();
    await dialog(page).getByRole("combobox", { name: "Show" }).selectOption("matched");
    await expect(row(page, 5001)).toContainText("Backlog Game");

    const start = Date.now();
    await row(page, 5001).getByRole("button", { name: /^Skip/ }).click();
    await expect(row(page, 5001)).toContainText("Skipped");
    expect(Date.now() - start).toBeLessThan(2000);
  });

  test("works by keyboard at 375px, and leaving the review asks first", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 });
    await openImport(page, username);
    await expect(dialog(page).getByLabel("CSV file")).toBeFocused();
    await pick(page, "Title,Rating\nBacklog Game,11\nA very long title that is not in the Catalog at all so it has to wrap,");
    await expect(row(page, 2)).toContainText("Matched");
    const overflow = await dialog(page).evaluate((el) =>
      [el, ...el.querySelectorAll("*")].some((node) => node.getBoundingClientRect().right > window.innerWidth + 1)
    );
    expect(overflow).toBe(false);

    await page.keyboard.press("Escape");
    const keep = dialog(page).getByRole("button", { name: "Keep going" });
    await expect(keep).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(row(page, 2)).toBeVisible();

    const importButton = dialog(page).getByRole("button", { name: "Import 1 Game" });
    for (let i = 0; i < 30 && !(await importButton.evaluate((el) => el === document.activeElement)); i++) {
      await page.keyboard.press("Tab");
    }
    await expect(importButton).toBeFocused();

    await page.keyboard.press("Escape");
    await dialog(page).getByRole("button", { name: "Leave", exact: true }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(page.getByRole("button", { name: `Account: ${username}` })).toBeFocused();
    expect(await everyGame(page)).toEqual([]);
  });
});
