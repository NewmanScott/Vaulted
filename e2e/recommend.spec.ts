import { test, expect, type Page } from "@playwright/test";
import { registerAccount, uniqueUsername } from "./helpers";

const dialog = (page: Page) => page.getByRole("dialog", { name: "Recommend a Game" });
const titles = (page: Page) => dialog(page).getByRole("heading", { level: 3 });
const button = (page: Page, name: string) => dialog(page).getByRole("button", { name, exact: true });
const row = (page: Page, title: string) =>
  dialog(page).getByRole("listitem").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
const open = (page: Page) => page.getByRole("button", { name: "Recommend a Game" }).click();
const statusFilter = (page: Page, name: string) =>
  page.getByRole("group", { name: "Filter by status" }).getByRole("button", { name, exact: true });
const HINT = "These aren't based on your taste yet. Rate Games in your Collection to improve them.";

/** Every title in the fake Catalog rated highly by enough people. */
const HIGHLY_RATED = [
  "Ember Trail",
  "Glass Orchard",
  "Iron Meridian",
  "Lantern Deep",
  "Paper Comet",
  "Quiet Harbour",
  "Tidewalker",
];

/** Signs up, with these Games already in the Collection. */
async function start(page: Page, games: { igdbId: number; status: string; rating?: number }[] = []) {
  await page.goto("/");
  await registerAccount(page, uniqueUsername("rec"));
  if (games.length === 0) return;
  const token = await page.evaluate(() => localStorage.getItem("vaulted_token"));
  const response = await page.request.post("/api/games/import", {
    headers: { Authorization: `Bearer ${token}` },
    data: { games },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
}

/** The titles on screen, once the request that `ask` makes has been answered and shown. */
async function titlesAfter(page: Page, ask: () => Promise<void>): Promise<string[]> {
  const [response] = await Promise.all([
    page.waitForResponse((res) => res.url().includes("/api/games/recommendations")),
    ask(),
  ]);
  const expected = (await response.json()).titles.map(({ title }: { title: string }) => title);
  await expect(titles(page)).toHaveText(expected);
  return expected;
}

test.describe("Recommend a Game", () => {
  test("has its button in the header under every Status filter; Suggest a Game only under Backlog", async ({ page }) => {
    await start(page);
    for (const name of ["All Games", "Playing", "Complete", "Backlog", "Dropped"]) {
      await statusFilter(page, name).click();
      await expect(statusFilter(page, name)).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByRole("banner").getByRole("button", { name: "Recommend a Game" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Suggest a Game" })).toHaveCount(name === "Backlog" ? 1 : 0);
    }
  });

  test("with nothing rated goes through every highly rated title once, then starts over", async ({ page }) => {
    await start(page);

    const seen = await titlesAfter(page, () => open(page));
    expect(seen).toHaveLength(3);
    await expect(dialog(page).getByText(HINT, { exact: true })).toBeVisible();
    await expect(dialog(page).getByText("Highly rated in the Catalog", { exact: true })).toHaveCount(3);
    await expect(dialog(page).getByRole("status")).toContainText(`Recommended: ${seen[0]}, 2019. Highly rated`);
    await expect(dialog(page).getByRole("status")).toContainText(HINT);

    // Closing and opening again counts as asking for others.
    await page.keyboard.press("Escape");
    seen.push(...(await titlesAfter(page, () => open(page))));
    seen.push(...(await titlesAfter(page, () => button(page, "Show others").click())));
    expect(seen.sort()).toEqual(HIGHLY_RATED);

    await button(page, "Show others").click();
    await expect(dialog(page).getByText("That's every recommendation for now", { exact: true })).toBeVisible();
    await expect(dialog(page).getByRole("status")).toContainText("That's every recommendation for now");
    await expect(button(page, "Start over")).toBeFocused();
    expect(await titlesAfter(page, () => button(page, "Start over").press("Enter"))).toHaveLength(3);
  });

  test("recommends by Rating and Genre, saying why", async ({ page }) => {
    // Role-playing and Adventure. The fake Catalog lists two titles as similar.
    await start(page, [{ igdbId: 1001, status: "complete", rating: 10 }]);

    const seen = await titlesAfter(page, () => open(page));
    await expect(dialog(page).getByText(HINT, { exact: true })).toHaveCount(0);
    seen.push(...(await titlesAfter(page, () => button(page, "Show others").click())));
    expect(seen.sort()).toEqual(["Ember Trail", "Iron Meridian", "Lantern Deep", "Thin Crowd", "Tidewalker"]);

    await titlesAfter(page, async () => {
      await button(page, "Show others").click();
      await expect(button(page, "Start over")).toBeVisible();
    });
    const reasons = new Map<string, string>();
    const collect = async (ask: () => Promise<void>) => {
      for (const title of await titlesAfter(page, ask)) {
        reasons.set(title, await row(page, title).getByRole("paragraph").nth(1).innerText());
      }
    };
    await collect(() => button(page, "Start over").click());
    await collect(() => button(page, "Show others").click());
    expect(Object.fromEntries(reasons)).toEqual({
      "Ember Trail": "Because you rated Playwright Test Game 10",
      "Thin Crowd": "Because you rated Playwright Test Game 10",
      "Lantern Deep": "Because you rate Adventure highly",
      Tidewalker: "Because you rate Role-playing (RPG) highly",
      "Iron Meridian": "Because you rate Role-playing (RPG) highly",
    });
  });

  test("adds a title to the Backlog by keyboard, and shows it there once closed", async ({ page }) => {
    await start(page);
    await page.getByRole("button", { name: "Recommend a Game" }).focus();
    const [title] = await titlesAfter(page, () => page.keyboard.press("Enter"));

    await button(page, `Add to Backlog: ${title}`).focus();
    await page.keyboard.press("Enter");
    await expect(button(page, `Added to Backlog: ${title}`)).toBeFocused();
    await expect(button(page, `Added to Backlog: ${title}`)).toHaveAttribute("aria-disabled", "true");

    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    await expect(page.getByRole("button", { name: "Recommend a Game" })).toBeFocused();
    await expect(page.getByText(`Added ${title}. Showing Backlog.`)).toBeVisible();
    await expect(statusFilter(page, "Backlog")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("main").getByRole("link", { name: title, exact: true })).toBeVisible();
  });

  test("shows a title added just before the dialog closed", async ({ page }) => {
    await start(page);
    const [title] = await titlesAfter(page, () => open(page));
    let answer!: () => void;
    const held = new Promise<void>((resolve) => (answer = resolve));
    await page.route("**/api/games", async (route) => {
      if (route.request().method() === "POST") await held;
      await route.continue();
    });

    await button(page, `Add to Backlog: ${title}`).click();
    await expect(row(page, title).getByText("Adding…")).toBeVisible();
    await page.keyboard.press("Escape");
    answer();

    await expect(page.getByText(`Added ${title}. Showing Backlog.`)).toBeVisible();
    await expect(page.locator("main").getByRole("link", { name: title, exact: true })).toBeVisible();
  });

  test("says when titles can't be loaded or added, and can try again", async ({ page }) => {
    await start(page);
    let down = true;
    const broken = "The Catalog is down.";
    await page.route("**/api/games{,/recommendations}", (route) =>
      down && route.request().method() === "POST"
        ? route.fulfill({ status: 500, json: { error: broken } })
        : route.continue()
    );

    await open(page);
    await expect(dialog(page).getByRole("alert")).toHaveText(broken);
    down = false;
    const [title, ...others] = await titlesAfter(page, () => button(page, "Try again").press("Enter"));
    await expect(dialog(page).getByRole("alert")).toHaveCount(0);
    expect(await dialog(page).evaluate((panel) => panel.contains(document.activeElement))).toBe(true);

    down = true;
    await button(page, `Add to Backlog: ${title}`).click();
    await expect(row(page, title).getByRole("alert")).toHaveText(broken);
    // The titles stay when others can't be loaded.
    await button(page, "Show others").click();
    await expect(dialog(page).getByRole("alert").last()).toHaveText(broken);
    await expect(titles(page)).toHaveText([title, ...others]);

    down = false;
    await button(page, `Add to Backlog: ${title}`).click();
    await expect(button(page, `Added to Backlog: ${title}`)).toBeVisible();
  });

  test("says an Add failed even when the dialog was closed and opened again meanwhile", async ({ page }) => {
    await start(page);
    const [title] = await titlesAfter(page, () => open(page));
    let answer!: () => void;
    const held = new Promise<void>((resolve) => (answer = resolve));
    await page.route("**/api/games", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      await held;
      await route.fulfill({ status: 500, json: { error: "The vault door is stuck." } });
    });

    await button(page, `Add to Backlog: ${title}`).click();
    await page.keyboard.press("Escape");
    await titlesAfter(page, () => open(page));
    answer();

    await expect(page.getByText("The vault door is stuck.")).toBeVisible();
  });

  test("still says it ran out while starting over, and when that fails", async ({ page }) => {
    await start(page, HIGHLY_RATED.map((_, i) => ({ igdbId: 2001 + i, status: "backlog" })).slice(1));
    await titlesAfter(page, () => open(page));
    await button(page, "Show others").click();
    await expect(button(page, "Start over")).toBeVisible();

    await page.route("**/api/games/recommendations", (route) =>
      route.fulfill({ status: 500, json: { error: "The Catalog is down." } })
    );
    await button(page, "Start over").click();
    await expect(dialog(page).getByRole("alert")).toHaveText("The Catalog is down.");
    await expect(dialog(page).getByRole("status")).toContainText("That's every recommendation for now");

    await page.unroute("**/api/games/recommendations");
    expect(await titlesAfter(page, () => button(page, "Try again").click())).toEqual(["Ember Trail"]);
  });

  test("fits a 375px screen", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await start(page, [{ igdbId: 1001, status: "backlog" }]);
    const opener = page.getByRole("button", { name: "Recommend a Game" });
    const box = (await opener.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    // The primary button is last in the header, so it is the first to be pushed off.
    const add = (await page.getByRole("button", { name: "Add Game", exact: true }).boundingBox())!;
    expect(add.x + add.width).toBeLessThanOrEqual(375 - 16);

    await page.route("**/api/games/recommendations", async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      body.titles[0].title = "The Extraordinarily Long Adventure of Llanfairpwllgwyngyllgogerychwyrndrobwll";
      await route.fulfill({ response, json: body });
    });
    await titlesAfter(page, () => open(page));
    const outside = await dialog(page).evaluate((panel) =>
      [panel, ...panel.querySelectorAll(":not(.sr-only)")].filter((el) => {
        const { left, right } = el.getBoundingClientRect();
        return left < 0 || right > 375;
      }).length
    );
    expect(outside).toBe(0);
    await button(page, "Show others").click({ trial: true });
  });
});
