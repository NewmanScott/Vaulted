import { test, expect } from "@playwright/test";
import {
  loginAccount,
  openAuthModal,
  openUserMenu,
  registerAccount,
  TEST_PASSWORD,
  uniqueUsername,
} from "./helpers";

test.describe("Authentication", () => {
  test("shows login prompt when logged out", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Login", exact: true })).toBeVisible();
    await expect(page.getByText("Log in to see your collection")).toBeVisible();
  });

  test("creates a new account", async ({ page }) => {
    const username = uniqueUsername("register");

    await page.goto("/");
    await registerAccount(page, username);

    await expect(page.getByRole("button", { name: "Add Game", exact: true })).toBeVisible();
  });

  test("logs in with an existing account", async ({ page }) => {
    const username = uniqueUsername("login");

    await page.goto("/");
    await registerAccount(page, username);
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    await loginAccount(page, username, TEST_PASSWORD);
    await expect(page.getByRole("button", { name: "Add Game", exact: true })).toBeVisible();
  });

  test("logs out from the user menu", async ({ page }) => {
    const username = uniqueUsername("logout");

    await page.goto("/");
    await registerAccount(page, username);

    await openUserMenu(page, username);
    await page.getByRole("menuitem", { name: "Logout" }).click();

    await expect(page.getByRole("button", { name: "Login", exact: true })).toBeVisible();
  });

  test("logs out when the session expires", async ({ page }) => {
    const username = uniqueUsername("expired");

    await page.goto("/");
    // The first load starts a moment after logging in. With the expired token it would log out before the search.
    const firstLoad = page.waitForResponse((res) => new URL(res.url()).pathname === "/api/games");
    await registerAccount(page, username);
    await firstLoad;

    // Stand in for an expired token: the server rejects it like any invalid one.
    await page.evaluate(() => localStorage.setItem("vaulted_token", "expired-token"));
    const rejected = page.waitForResponse(
      (res) => res.url().includes("/api/games") && res.status() === 401
    );
    await page.getByLabel("Search your collection").filter({ visible: true }).fill("anything");
    await rejected;

    await expect(page.getByRole("button", { name: "Login", exact: true })).toBeVisible();
    await expect(page.getByText("Log in to see your collection")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("vaulted_token"))).toBeNull();
  });

  test("shows an error for invalid login credentials", async ({ page }) => {
    await page.goto("/");
    await openAuthModal(page);
    await page.locator('input[autocomplete="username"]').fill("nonexistent_user_12345");
    await page.locator('input[autocomplete="current-password"]').fill("wrongpassword");
    await page.locator("form").getByRole("button", { name: "Login" }).click();

    await expect(page.getByText(/invalid username or password/i)).toBeVisible();
  });

  test("says to wait after too many failed logins", async ({ page }) => {
    // The server tests reach the real limit, which doesn't apply to this machine.
    const error = "Too many attempts. Wait 15 minutes and try again.";
    await page.route("**/api/auth/login", (route) =>
      route.fulfill({ status: 429, headers: { "Retry-After": "900" }, json: { error } })
    );
    await page.goto("/");
    await openAuthModal(page);
    await page.locator('input[autocomplete="username"]').fill("ada");
    await page.locator('input[autocomplete="current-password"]').fill("wrongpassword");
    await page.locator("form").getByRole("button", { name: "Login" }).click();

    await expect(page.getByRole("alert")).toHaveText(error);
  });
});
