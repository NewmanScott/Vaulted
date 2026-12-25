import { test, expect } from "@playwright/test";

// Throwaway: proves CI uploads the Playwright report when e2e fails. Never merge.
test("deliberate failure", async ({ page }) => {
  await page.goto("/");
  expect(1).toBe(2);
});
