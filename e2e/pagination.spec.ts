import { test, expect } from "@playwright/test";
import { registerAccount, seedGames, uniqueUsername } from "./helpers";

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
});
