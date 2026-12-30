import { expect, test, type Page } from "@playwright/test";
import { openStatsModal, openUserMenu, registerAccount, uniqueUsername } from "./helpers";

async function addGame(page: Page) {
  const token = await page.evaluate(() => localStorage.getItem("vaulted_token"));
  const response = await page.request.post("/api/games", {
    headers: { Authorization: `Bearer ${token}` },
    data: { igdbId: 1001, title: "Focus Game", status: "playing", genres: [], platforms: [] },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  await page.reload();
}

test("the font comes from the app itself", async ({ page }) => {
  const outside: string[] = [];
  page.on("request", (request) => {
    const { protocol, hostname } = new URL(request.url());
    if (protocol.startsWith("http") && hostname !== "localhost") outside.push(request.url());
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Login", exact: true })).toBeVisible();

  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter(({ status }) => status === "loaded").map(({ family }) => family);
  });
  expect(loaded.join()).toContain("Inter Variable");
  expect(outside).toEqual([]);
});

test("a tap on a phone's list row reaches the control under it", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/");
  await registerAccount(page, uniqueUsername("tap"));
  await addGame(page);
  await page.getByRole("button", { name: "View" }).click();
  await page.getByRole("button", { name: "List" }).click();
  await page.keyboard.press("Escape");

  for (const name of [/^Status:/, /^Rating:/, "Edit", /^Remove/]) {
    const control = page.locator("main").getByRole("button", { name, exact: true }).last();
    // Its own text, from top to bottom, not covered by a neighbour's larger hit area.
    const covered = await control.evaluate((button) => {
      const { left, right, top, bottom } = button.getBoundingClientRect();
      return [top + 1, (top + bottom) / 2, bottom - 1].filter((y) => {
        const hit = document.elementFromPoint((left + right) / 2, y);
        return !(hit && button.contains(hit));
      });
    });
    expect(covered, String(name)).toEqual([]);
  }
});

test("keyboard focus shows on controls that arrow keys reach", async ({ page }) => {
  await page.goto("/");
  await registerAccount(page, uniqueUsername("look"));
  await addGame(page);

  await page.getByRole("button", { name: /^Status: Playing/ }).press("Enter");
  const current = page.getByRole("menuitemradio", { name: "Playing" });
  await expect(current).toBeFocused();
  await expect(current).toHaveCSS("outline-style", "solid");
  await expect(current).toHaveCSS("outline-color", "rgb(79, 140, 255)");
});

test("an empty field's edge stands out from what is around it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Login", exact: true }).click();

  // WCAG 2.2 asks for 3:1 between a control's edge and its background.
  const contrast = await page.getByLabel("Password").evaluate((field) => {
    const luminance = (color: string) => {
      const [r, g, b] = color.match(/[\d.]+/g)!.map((n) => {
        const c = Number(n) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const edge = luminance(getComputedStyle(field).borderColor);
    const around = luminance(getComputedStyle(field.closest('[role="dialog"]')!).backgroundColor);
    return (Math.max(edge, around) + 0.05) / (Math.min(edge, around) + 0.05);
  });
  expect(contrast).toBeGreaterThanOrEqual(3);
});

test("tabbing out of the account menu closes it, so it can't cover what has focus", async ({ page }) => {
  const username = uniqueUsername("menu");
  await page.goto("/");
  await registerAccount(page, username);
  await openUserMenu(page, username);

  await page.getByRole("menuitem", { name: "Logout" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("banner").getByRole("button", { name: "Add Game", exact: true })).toBeFocused();
  await expect(page.getByRole("menu")).toBeHidden();
});

test("Stats scrolls by keyboard when it has no control to focus", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 480 });
  await page.goto("/");
  await registerAccount(page, uniqueUsername("stats_keys"));
  await openStatsModal(page);

  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("End");
  await expect(page.getByRole("dialog").getByText("Dropped", { exact: true })).toBeInViewport();
});
