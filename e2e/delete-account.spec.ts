import { readFile } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import { loginAccount, openAuthModal, openUserMenu, registerAccount, seedGames, TEST_PASSWORD, uniqueUsername } from "./helpers";

const DELETED = "Your account and its Collection are deleted.";

const dialogButton = (page: Page, name: string) => page.getByRole("dialog").getByRole("button", { name, exact: true });
const loginButton = (page: Page) => page.getByRole("button", { name: "Login", exact: true });

async function openDeleteAccount(page: Page, username: string) {
  await openUserMenu(page, username);
  await page.getByRole("menuitem", { name: "Profile" }).click();
  await dialogButton(page, "Delete account").click();
  await expect(page.getByRole("dialog", { name: "Delete account" })).toBeVisible();
}

test.describe("Delete account", () => {
  test("offers an Export, deletes the account and leaves another player's Games", async ({ page, browser }) => {
    // Two browsers, and a password hash for each of five steps.
    test.slow();
    const username = uniqueUsername("gone");
    const otherUsername = uniqueUsername("stays");
    await page.goto("/");
    await registerAccount(page, username);
    await seedGames(page, 2);
    const otherContext = await browser.newContext();
    const other = await otherContext.newPage();
    await other.goto("/");
    await registerAccount(other, otherUsername);
    await seedGames(other, 2);

    await openDeleteAccount(page, username);
    await expect(page.getByRole("dialog")).toContainText("They can't be recovered.");
    const [download] = await Promise.all([page.waitForEvent("download"), dialogButton(page, "Export JSON").click()]);
    expect(JSON.parse(await readFile(await download.path(), "utf8"))).toHaveLength(2);
    await page.getByLabel("Current password").fill(TEST_PASSWORD);
    await dialogButton(page, "Delete account").click();

    await expect(page.getByRole("status").getByText(DELETED)).toBeVisible();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(loginButton(page)).toBeVisible();
    await page.reload();
    await openAuthModal(page);
    await page.locator('input[autocomplete="username"]').fill(username);
    await page.locator('input[autocomplete="current-password"]').fill(TEST_PASSWORD);
    await page.locator("form").getByRole("button", { name: "Login" }).click();
    await expect(page.getByRole("alert")).toHaveText("Invalid username or password");

    await other.reload();
    await expect(other.getByRole("heading", { name: "Game 01", level: 3 })).toBeVisible();
    await expect(other.getByRole("heading", { name: "Game 02", level: 3 })).toBeVisible();
    await otherContext.close();
  });

  test("works by keyboard at 375px, and a wrong password or Cancel deletes nothing", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    const username = uniqueUsername("gone");
    await page.goto("/");
    await registerAccount(page, username);

    await openUserMenu(page, username);
    await page.getByRole("menuitem", { name: "Profile" }).click();
    await dialogButton(page, "Delete account").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Current password")).toBeFocused();
    await page.keyboard.type("not-my-password");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert")).toHaveText("Your current password is wrong");
    await expect(page.getByRole("alert")).toBeInViewport();
    for (const name of ["Cancel", "Delete account"]) {
      await expect(dialogButton(page, name)).toBeInViewport({ ratio: 1 });
    }
    const { left, right } = await page.getByRole("dialog").evaluate((panel) => panel.getBoundingClientRect());
    expect(left).toBeGreaterThanOrEqual(0);
    expect(right).toBeLessThanOrEqual(375);

    await dialogButton(page, "Cancel").focus();
    await page.keyboard.press("Enter");
    await expect(dialogButton(page, "Delete account")).toBeFocused();
    await page.keyboard.press("Escape");
    await openUserMenu(page, username);
    await page.getByRole("menuitem", { name: "Logout" }).click();
    await loginAccount(page, username);

    await openDeleteAccount(page, username);
    await page.keyboard.type(TEST_PASSWORD);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(dialogButton(page, "Delete account")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status").getByText(DELETED)).toBeVisible();
    await expect(loginButton(page)).toBeVisible();
  });

  test("a failed deletion stays on screen until it is answered, and can be tried again", async ({ page }) => {
    const username = uniqueUsername("gone");
    await page.goto("/");
    await registerAccount(page, username);
    let fail = () => {};
    const failing = new Promise<void>((resolve) => (fail = resolve));
    await page.route("**/api/auth/delete", async (route) => {
      await failing;
      await route.fulfill({ status: 500, json: {} });
    });

    await openDeleteAccount(page, username);
    await page.keyboard.type(TEST_PASSWORD);
    await page.keyboard.press("Enter");
    await expect(dialogButton(page, "Deleting…")).toBeVisible();
    await page.keyboard.press("Escape");
    fail();
    await expect(page.getByRole("alert")).toHaveText("Your account wasn't deleted. Try again.");

    await page.unroute("**/api/auth/delete");
    await dialogButton(page, "Delete account").click();
    await expect(page.getByRole("status").getByText(DELETED)).toBeVisible();
  });

  test("says the account is gone even when the answer is lost on the way", async ({ page }) => {
    const username = uniqueUsername("gone");
    await page.goto("/");
    await registerAccount(page, username);
    await page.route("**/api/auth/delete", async (route) => {
      await route.fetch();
      await route.abort();
    });

    await openDeleteAccount(page, username);
    await page.keyboard.type(TEST_PASSWORD);
    await page.keyboard.press("Enter");

    await expect(page.getByRole("status").getByText(DELETED)).toBeVisible();
    await expect(loginButton(page)).toBeVisible();
  });

  test("deleting leaves another player who logged in from a second tab meanwhile", async ({ page, context }) => {
    test.slow();
    const username = uniqueUsername("gone");
    const otherUsername = uniqueUsername("stays");
    await page.goto("/");
    await registerAccount(page, username);
    let answer = () => {};
    const loggedIn = new Promise<void>((resolve) => (answer = resolve));
    await page.route("**/api/auth/delete", async (route) => {
      const response = await route.fetch();
      await loggedIn;
      await route.fulfill({ response });
    });
    await openDeleteAccount(page, username);
    await page.keyboard.type(TEST_PASSWORD);
    await page.keyboard.press("Enter");

    const token = await page.request
      .post("/api/auth/register", { data: { username: otherUsername, password: TEST_PASSWORD } })
      .then(async (response) => (await response.json()).token as string);
    const secondTab = await context.newPage();
    await secondTab.goto("/");
    await secondTab.evaluate((value) => localStorage.setItem("vaulted_token", value), token);
    answer();

    await expect(page.getByRole("button", { name: otherUsername })).toBeVisible();
  });

  test("deleting with a removal's Undo still open shows no error", async ({ page }) => {
    const username = uniqueUsername("gone");
    await page.goto("/");
    await registerAccount(page, username);
    await seedGames(page, 1);
    await page.reload();
    await page.getByRole("button", { name: "Remove Game 01" }).click();
    await dialogButton(page, "Remove").click();
    await openDeleteAccount(page, username);
    await page.keyboard.type(TEST_PASSWORD);
    // Only from the answer on: on a slow run the Undo may run out by itself before it.
    let deleted = false;
    let removals = 0;
    page.on("response", (response) => {
      if (response.url().endsWith("/api/auth/delete")) deleted = true;
    });
    page.on("request", (request) => {
      if (deleted && request.method() === "DELETE") removals++;
    });
    await page.keyboard.press("Enter");

    await expect(page.getByRole("status").getByText(DELETED)).toBeVisible();
    expect(removals).toBe(0);
  });
});
