import { readFile } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import { localToday } from "../src/lib/gameDates";
import { openUserMenu, registerAccount, seedGames, uniqueUsername } from "./helpers";

const HEADER =
  "Catalog id,Title,Release year,Status,Rating,Platform,Started,Finished,Notes,Genres,Available platforms,Date added";
const NOTES = '=Pokémon, "great"\nsecond line';

async function exportAs(page: Page, username: string, format: "CSV" | "JSON") {
  await openUserMenu(page, username);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: `Export ${format}` }).click(),
  ]);
  return { name: download.suggestedFilename(), text: await readFile(await download.path(), "utf8") };
}

/** Adds one Game with awkward text and every field filled in, and returns when it was added. */
async function addAwkwardGame(page: Page): Promise<string> {
  const token = await page.evaluate(() => localStorage.getItem("vaulted_token"));
  const headers = { Authorization: `Bearer ${token}` };
  const added = await page.request.post("/api/games", {
    headers,
    data: {
      igdbId: 5,
      title: "-Awkward, Game",
      releaseYear: 2020,
      genres: [{ id: 31, name: "Adventure" }],
      platforms: [{ id: 130, name: "Nintendo Switch" }],
      status: "complete",
    },
  });
  const { _id, addedAt } = await added.json();
  const saved = await page.request.patch(`/api/games/${_id}`, {
    headers,
    data: { rating: 0, notes: NOTES, startedOn: "2026-01-02", finishedOn: "2026-02-03" },
  });
  expect(saved.ok(), await saved.text()).toBeTruthy();
  return addedAt;
}

test.describe("Exporting the Collection", () => {
  let username: string;

  test.beforeEach(async ({ page }) => {
    username = uniqueUsername("export");
    await page.goto("/");
    await registerAccount(page, username);
  });

  test("both files hold every Game, past the largest page and whatever filter is active", async ({ page }) => {
    await seedGames(page, 101);
    await page.reload();
    await page.getByLabel("Filter by status").getByRole("button", { name: "Backlog" }).click();
    await expect(page.getByRole("heading", { name: "Game 101", level: 3 })).toBeHidden();
    const titles = Array.from({ length: 101 }, (_, i) => `Game ${String(i + 1).padStart(2, "0")}`);

    const csv = await exportAs(page, username, "CSV");
    expect(csv.text.trim().split("\r\n").slice(1).map((row) => row.split(",")[1])).toEqual(titles);

    const json = await exportAs(page, username, "JSON");
    expect(JSON.parse(json.text).map((game: { title: string }) => game.title)).toEqual(titles);
  });

  test("both files keep every field and awkward characters, and are named with the date", async ({ page }) => {
    const addedAt = await addAwkwardGame(page);

    const csv = await exportAs(page, username, "CSV");
    expect(csv.name).toBe(`vaulted-collection-${localToday()}.csv`);
    expect(csv.text).toBe(
      `\uFEFF${HEADER}\r\n5,"'-Awkward, Game",2020,complete,0,Nintendo Switch,2026-01-02,2026-02-03,` +
        `"'=Pokémon, ""great""\nsecond line",Adventure,Nintendo Switch,${addedAt}\r\n`
    );

    const json = await exportAs(page, username, "JSON");
    expect(json.name).toBe(`vaulted-collection-${localToday()}.json`);
    expect(JSON.parse(json.text)).toEqual([
      {
        catalogId: 5,
        title: "-Awkward, Game",
        releaseYear: 2020,
        status: "complete",
        rating: 0,
        platform: "Nintendo Switch",
        startedOn: "2026-01-02",
        finishedOn: "2026-02-03",
        notes: NOTES,
        genres: ["Adventure"],
        availablePlatforms: ["Nintendo Switch"],
        addedAt,
      },
    ]);
  });

  test("leaves out a Game just removed, while its Undo is still on screen", async ({ page }) => {
    await seedGames(page, 2);
    await page.reload();
    await page.getByRole("button", { name: "Remove Game 01" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click();

    const json = await exportAs(page, username, "JSON");
    expect(JSON.parse(json.text).map((game: { title: string }) => game.title)).toEqual(["Game 02"]);
    await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeVisible();
  });

  test("keeps a Game whose removal is undone while the export is loading", async ({ page }) => {
    await seedGames(page, 2);
    await page.reload();
    await page.getByRole("button", { name: "Remove Game 01" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click();

    let answer = () => {};
    const undone = new Promise<void>((resolve) => (answer = resolve));
    await page.route("**/api/games/all", async (route) => {
      await undone;
      await route.continue();
    });
    const exporting = exportAs(page, username, "JSON");
    await page.waitForRequest("**/api/games/all");
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Game 01", level: 3 })).toBeVisible();
    answer();

    const json = await exporting;
    expect(JSON.parse(json.text).map((game: { title: string }) => game.title)).toEqual(["Game 01", "Game 02"]);
  });

  test("an empty Collection gives a valid file with no Games", async ({ page }) => {
    expect((await exportAs(page, username, "CSV")).text).toBe(`\uFEFF${HEADER}\r\n`);
    expect(JSON.parse((await exportAs(page, username, "JSON")).text)).toEqual([]);
  });

  test("a failed export says so and downloads nothing", async ({ page }) => {
    await page.route("**/api/games/all", (route) => route.fulfill({ status: 500, json: {} }));
    let downloads = 0;
    page.on("download", () => downloads++);

    await openUserMenu(page, username);
    await page.getByRole("menuitem", { name: "Export CSV" }).click();

    await expect(page.getByRole("status").getByText("Your Collection couldn't be exported. Try again.")).toBeVisible();
    expect(downloads).toBe(0);
  });

  test("works by keyboard at 375px", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 });
    const trigger = page.getByRole("button", { name: `Account: ${username}` });

    for (const [tabs, format] of [[1, "CSV"], [2, "JSON"]] as const) {
      await trigger.focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("menuitem", { name: "Profile" })).toBeFocused();
      for (let i = 0; i < tabs; i++) await page.keyboard.press("Tab");
      const item = page.getByRole("menuitem", { name: `Export ${format}` });
      await expect(item).toBeFocused();
      await expect(item).toBeInViewport({ ratio: 1 });

      const [download] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Enter")]);
      expect(download.suggestedFilename()).toMatch(new RegExp(`\\.${format.toLowerCase()}$`));
      await expect(trigger).toBeFocused();
    }
  });
});
