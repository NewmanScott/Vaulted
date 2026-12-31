import { test, expect } from "@playwright/test";
import { registerAccount, uniqueUsername } from "./helpers";

test.describe("Navigation", () => {
  test("the empty collection offers a button that opens Add Game", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("empty"));

    await expect(page.getByText("Your collection is empty.")).toBeVisible();
    await page.getByRole("button", { name: "Add your first Game" }).click();
    await expect(page.getByRole("heading", { name: "Add Game" })).toBeVisible();
  });

  test("keyboard shortcuts search, add and filter, but not while typing", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("keys"));
    await page.locator("main").focus();

    await page.keyboard.press("3");
    await expect(page.getByRole("button", { name: "Complete", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("1");
    await expect(page.getByRole("button", { name: "All Games", exact: true })).toHaveAttribute("aria-pressed", "true");

    await page.keyboard.press("/");
    const search = page.getByRole("searchbox", { name: "Search your collection" }).first();
    await expect(search).toBeFocused();
    await page.keyboard.type("a2");
    await expect(search).toHaveValue("a2");
    await expect(page.getByRole("heading", { name: "Add Game" })).toBeHidden();
    await expect(page.getByRole("button", { name: "All Games", exact: true })).toHaveAttribute("aria-pressed", "true");

    await page.locator("main").focus();
    await page.keyboard.press("a");
    await expect(page.getByRole("heading", { name: "Add Game" })).toBeVisible();
    // Typing in the palette does not trigger the shortcuts behind it.
    await page.keyboard.press("2");
    await expect(page.getByRole("button", { name: "All Games", exact: true })).toHaveAttribute("aria-pressed", "true");
  });

  test("layout is in the row, and the View menu holds games per page and the shortcuts", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("view"));

    const list = page.getByRole("group", { name: "Layout" }).getByRole("button", { name: "List" });
    await list.click();
    await expect(list).toHaveAttribute("aria-pressed", "true");

    const view = page.getByRole("button", { name: "View", exact: true });
    await view.click();
    await expect(view).toHaveAttribute("aria-expanded", "true");

    const pageSizes = page.getByRole("group", { name: "Games per page" });
    await expect(pageSizes.getByRole("button")).toHaveText(["10", "50", "100"]);
    await expect(pageSizes.getByRole("button", { name: "10", exact: true })).toHaveAttribute("aria-pressed", "true");
    await pageSizes.getByRole("button", { name: "50" }).click();
    await expect(pageSizes.getByRole("button", { name: "50" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Status filter", { exact: true })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(view).toHaveAttribute("aria-expanded", "false");
    await expect(view).toBeFocused();
  });

  test("Add Game opened from the View menu gives focus back to it", async ({ page }) => {
    await page.goto("/");
    await registerAccount(page, uniqueUsername("back"));

    await page.getByRole("button", { name: "View", exact: true }).click();
    const size = page.getByRole("group", { name: "Games per page" }).getByRole("button", { name: "10", exact: true });
    await expect(size).toBeFocused();
    await page.keyboard.press("a");
    await expect(page.getByRole("searchbox", { name: "Search for a game to add" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(size).toBeFocused();
  });
});
