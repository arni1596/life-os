import { expect, test } from "@playwright/test";

const sizes = [
  { name: "mobile", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 800 },
  { name: "wide", width: 1440, height: 900 },
] as const;

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-20T15:00:00") });
  await page.addInitScript(() => {
    localStorage.clear();
    indexedDB.deleteDatabase("life-os");
  });
});

for (const size of sizes) {
  test(`today and week at ${size.name}`, async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "Visual snapshots are checked in Chromium.");
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Day ribbon" })).toBeVisible();
    await expect(page).toHaveScreenshot(`today-${size.name}.png`, { fullPage: true, animations: "disabled" });
    const nav = page.locator(".mobile-nav").or(page.locator(".masthead nav")).locator("visible=true").first();
    await nav.getByRole("button", { name: "Week", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Week" })).toBeVisible();
    await expect(page).toHaveScreenshot(`week-${size.name}.png`, { fullPage: true, animations: "disabled" });
  });
}
