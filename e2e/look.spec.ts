import { expect, test } from "@playwright/test";
import { registerAccount, uniqueUsername } from "./helpers";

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

test("keyboard focus shows on controls that arrow keys reach", async ({ page }) => {
  await page.goto("/");
  await registerAccount(page, uniqueUsername("look"));
  const token = await page.evaluate(() => localStorage.getItem("vaulted_token"));
  const response = await page.request.post("/api/games", {
    headers: { Authorization: `Bearer ${token}` },
    data: { igdbId: 1001, title: "Focus Game", status: "playing", genres: [], platforms: [] },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  await page.reload();

  await page.getByRole("button", { name: /^Status: Playing/ }).press("Enter");
  const current = page.getByRole("menuitemradio", { name: "Playing" });
  await expect(current).toBeFocused();
  await expect(current).toHaveCSS("outline-style", "solid");
  await expect(current).toHaveCSS("outline-color", "rgb(79, 140, 255)");
});
