import { test, expect } from "@playwright/test";
import { registerAccount, openUserMenu, uniqueUsername } from "./helpers";

test.describe("Profile", () => {
  test("saves profile details", async ({ page }) => {
    const username = uniqueUsername("profile");

    await page.goto("/");
    await registerAccount(page, username);

    await openUserMenu(page, username);
    await page.getByRole("menuitem", { name: "Profile" }).click();
    await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();

    await page.locator('input[autocomplete="given-name"]').fill("Test");
    await page.locator('input[autocomplete="family-name"]').fill("User");
    await page.locator('input[autocomplete="email"]').fill("test.user@example.com");
    await page.locator('input[type="date"]').fill("1995-06-15");
    await page.getByRole("button", { name: "Save Profile" }).click();

    await expect(page.getByRole("heading", { name: "Profile" })).toBeHidden();

    await openUserMenu(page, username);
    await page.getByRole("menuitem", { name: "Profile" }).click();
    await expect(page.locator('input[autocomplete="given-name"]')).toHaveValue("Test");
    await expect(page.locator('input[autocomplete="family-name"]')).toHaveValue("User");
    await expect(page.locator('input[autocomplete="email"]')).toHaveValue("test.user@example.com");
    await expect(page.locator('input[type="date"]')).toHaveValue("1995-06-15");
  });
});
