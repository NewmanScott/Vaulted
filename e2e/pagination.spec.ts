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
    await seedGames(page, 11);
    await page.reload();

    const pagination = page.getByRole("navigation", { name: "Pagination" });
    await pagination.getByRole("button", { name: "Page 2" }).click();
    await expect(pagination.getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByText("Showing 11–11 of 11 games")).toBeVisible();

    await page.getByRole("combobox", { name: "Sort collection" }).selectOption({ label: "A–Z" });

    await expect(pagination.getByRole("button", { name: "Page 1" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByText("Showing 1–10 of 11 games")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Game 01", level: 3 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Game 11", level: 3 })).toBeHidden();
  });
});
