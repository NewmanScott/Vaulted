import { test, expect, type Page } from "@playwright/test";
import { registerAccount, uniqueUsername } from "./helpers";

/** Adds `count` Games straight through the API, titled "Game 01", "Game 02", … */
async function seedGames(page: Page, count: number) {
  const token = await page.evaluate(() => localStorage.getItem("vaulted_token"));
  for (let n = 1; n <= count; n++) {
    const title = `Game ${String(n).padStart(2, "0")}`;
    const response = await page.request.post("/api/games", {
      headers: { Authorization: `Bearer ${token}` },
      data: { igdbId: 900_000 + n, title, coverUrl: null, releaseYear: null, status: "playing" },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
  }
}

test.describe("Pagination", () => {
  test("changing the sort on page 2 shows page 1", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("pages"));
    await seedGames(page, 13);
    await page.reload();

    const pagination = page.getByRole("navigation", { name: "Pagination" });
    await pagination.getByRole("button", { name: "Page 2" }).click();
    await expect(pagination.getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByText("Showing 13–13 of 13 games")).toBeVisible();

    await page.getByRole("combobox", { name: "Sort collection" }).selectOption({ label: "A–Z" });

    await expect(pagination.getByRole("button", { name: "Page 1" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByText("Showing 1–12 of 13 games")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Game 01", level: 3 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Game 13", level: 3 })).toBeHidden();
  });

  test("a full page ends in a complete row at 1, 2 and 3 columns", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("rows"));
    await seedGames(page, 13);
    await page.reload();
    await expect(page.getByText("Showing 1–12 of 13 games")).toBeVisible();

    const titles = page.getByRole("heading", { name: /^Game \d+$/, level: 3 });
    /** How many cards sit on each row, top to bottom. */
    const cardsPerRow = () =>
      titles.evaluateAll((headings) => {
        const rows = new Map<number, number>();
        for (const heading of headings) {
          const top = Math.round(heading.getBoundingClientRect().top);
          rows.set(top, (rows.get(top) ?? 0) + 1);
        }
        return [...rows.values()];
      });

    for (const { width, rows } of [
      { width: 390, rows: Array(12).fill(1) },
      { width: 800, rows: Array(6).fill(2) },
      { width: 1400, rows: Array(4).fill(3) },
    ]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(cardsPerRow, { message: `cards per row at ${width}px` }).toEqual(rows);
    }
  });
});
