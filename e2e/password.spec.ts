import { test, expect, type Page } from "@playwright/test";
import { loginAccount, openAuthModal, openUserMenu, registerAccount, TEST_PASSWORD, uniqueUsername } from "./helpers";

const NEW_PASSWORD = "newpass456";

const dialogButton = (page: Page, name: string) => page.getByRole("dialog").getByRole("button", { name, exact: true });

async function openChangePassword(page: Page, username: string) {
  await openUserMenu(page, username);
  await page.getByRole("menuitem", { name: "Profile" }).click();
  await dialogButton(page, "Change password").click();
  await expect(page.getByRole("dialog", { name: "Change password" })).toBeVisible();
}

test.describe("Change password", () => {
  test("changes it, signs out the other session and keeps this one", async ({ page, browser }) => {
    // Two browsers, and a password hash for each of five steps.
    test.slow();
    const username = uniqueUsername("pass");
    await page.goto("/");
    await registerAccount(page, username);
    const otherContext = await browser.newContext();
    const other = await otherContext.newPage();
    await other.goto("/");
    await loginAccount(other, username);

    await openChangePassword(page, username);
    await page.getByLabel("Current password").fill(TEST_PASSWORD);
    await page.getByLabel("New password").fill(NEW_PASSWORD);
    await dialogButton(page, "Save password").click();
    await expect(page.getByText("Password changed. You're signed out everywhere else.")).toBeVisible();

    await page.reload();
    await expect(page.getByRole("button", { name: username })).toBeVisible();
    await other.reload();
    await expect(other.getByRole("button", { name: "Login", exact: true })).toBeVisible();

    await openAuthModal(other);
    await other.locator('input[autocomplete="username"]').fill(username);
    await other.locator('input[autocomplete="current-password"]').fill(TEST_PASSWORD);
    await other.locator("form").getByRole("button", { name: "Login" }).click();
    await expect(other.getByRole("alert")).toHaveText("Invalid username or password");
    await other.locator('input[autocomplete="current-password"]').fill(NEW_PASSWORD);
    await other.locator("form").getByRole("button", { name: "Login" }).click();
    await expect(other.getByRole("button", { name: username })).toBeVisible();
    await otherContext.close();
  });

  test("works by keyboard at 375px, and a wrong current password changes nothing", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 480 });
    const username = uniqueUsername("pass");
    await page.goto("/");
    await registerAccount(page, username);

    await openUserMenu(page, username);
    await page.getByRole("menuitem", { name: "Profile" }).click();
    await page.getByLabel("First name").fill("Ada");
    await dialogButton(page, "Change password").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Current password")).toBeFocused();

    await page.keyboard.type("not-my-password");
    await page.keyboard.press("Tab");
    await page.keyboard.type(NEW_PASSWORD);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert")).toHaveText("Your current password is wrong");
    await expect(page.getByRole("alert")).toBeInViewport();
    await expect(dialogButton(page, "Save password")).toBeInViewport({ ratio: 1 });
    const { left, right } = await page.getByRole("dialog").evaluate((panel) => panel.getBoundingClientRect());
    expect(left).toBeGreaterThanOrEqual(0);
    expect(right).toBeLessThanOrEqual(375);

    // Pressing the button keeps focus in the dialog too, so Tab and Escape still work.
    await dialogButton(page, "Save password").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert")).toHaveText("Your current password is wrong");
    await expect(dialogButton(page, "Save password")).toBeFocused();

    // Back in Profile, with focus where it was and the unsaved name still there.
    await dialogButton(page, "Cancel").focus();
    await page.keyboard.press("Enter");
    await expect(dialogButton(page, "Change password")).toBeFocused();
    await expect(page.getByLabel("First name")).toHaveValue("Ada");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();

    await openUserMenu(page, username);
    await page.getByRole("menuitem", { name: "Logout" }).click();
    await loginAccount(page, username);
  });
});
