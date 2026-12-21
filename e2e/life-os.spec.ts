import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test.beforeEach(async ({ page }) => {
  const morning = new Date();
  morning.setHours(7, 30, 0, 0);
  await page.clock.install({ time: morning });
  await page.addInitScript(() => {
    localStorage.clear();
    indexedDB.deleteDatabase("life-os");
  });
});

test("today shows capacity, categories, and a working minimum day", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Fixed/ }).first()).toBeVisible();
  await expect(page.locator(".plan-row").first()).toContainText("Flexible");
  await page.getByRole("button", { name: "Minimum day" }).click();
  await expect(page.getByRole("heading", { name: "Minimum day plan" })).toBeVisible();
  await page.getByRole("button", { name: "Full day" }).click();
  await expect(page.getByRole("heading", { name: "Full day plan" })).toBeVisible();
});

test("keyboard shortcuts open help and change day", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Day ribbon" })).toBeVisible();
  await page.keyboard.press("?");
  await expect(page.getByRole("heading", { name: "Keyboard shortcuts" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Keyboard shortcuts" })).toBeHidden();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("Earlier days stay as saved")).toBeVisible();
  await page.keyboard.press("t");
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
});

test("week, plan, settings, and demo stay usable", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" }).first();
  await nav.getByRole("button", { name: "Week", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Week" })).toBeVisible();
  await expect(page.getByText("Flexible").first()).toBeVisible();
  await expect(page.getByText("Work · Fixed").first()).toBeVisible();
  const sunday = page.locator(".week-day").filter({ hasText: "Today" });
  const times = await sunday.locator(".week-item > span:first-child").allTextContents();
  const minutes = times.map((value) => {
    const match = value.match(/(\d+):(\d+)\s*(AM|PM)/);
    if (!match) return -1;
    let hour = Number(match[1]) % 12;
    if (match[3] === "PM") hour += 12;
    return hour * 60 + Number(match[2]);
  });
  expect(minutes).toEqual([...minutes].sort((a, b) => a - b));
  await nav.getByRole("button", { name: "Plan", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Plan" })).toBeVisible();
  await nav.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByText("does not sync to another device")).toBeVisible();
  await page.getByRole("button", { name: "Restore sample week" }).click();
  await expect(page.getByRole("heading", { name: "Restore sample week" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  // Use a Monday so the demo includes the recurring commute conflict.
  await page.clock.setFixedTime(new Date(2026, 11, 21, 7, 30));
  await page.goto("/demo");
  await expect(page.getByText("fictional schedule")).toBeVisible();
  await expect(page.getByText("Morning review overlaps Commute.")).toBeVisible();
  await page.getByRole("button", { name: "Change Commute", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Edit commitment" })).toBeVisible();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Commute");
  await expect(page.getByRole("button", { name: "Edit in Plan" })).toBeVisible();
});

test("mobile today uses an agenda instead of a long timeline", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect(page.locator(".agenda")).toBeVisible();
  await expect(page.locator(".timeline")).toBeHidden();
  await page.getByRole("button", { name: "Show timeline" }).click();
  await expect(page.locator(".timeline")).toBeVisible();
});

async function seriousViolations(page: import("@playwright/test").Page) {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
}

test("today has no serious accessibility violations", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  expect(await seriousViolations(page)).toEqual([]);
});

test("week, plan, history, settings, and the commitment dialog stay accessible", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" }).first();
  for (const name of ["Week", "Plan", "History", "Settings"]) {
    await nav.getByRole("button", { name, exact: true }).click();
    await expect(page.getByRole("heading", { name })).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  }
  await nav.getByRole("button", { name: "Today", exact: true }).click();
  await page.getByRole("button", { name: "Add commitment" }).click();
  await expect(page.getByRole("heading", { name: "Add commitment" })).toBeVisible();
  await expect(page.locator('[data-slot="dialog-content"]')).toHaveCSS("opacity", "1");
  expect(await seriousViolations(page)).toEqual([]);
});

test("imported all-day events stay all day and transparent events do not block the day", async ({ page }) => {
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const next = new Date(now);
  next.setDate(now.getDate() + 1);
  const end = `${next.getFullYear()}${String(next.getMonth() + 1).padStart(2, "0")}${String(next.getDate()).padStart(2, "0")}`;
  const file = join(tmpdir(), "life-os-all-day.ics");
  writeFileSync(
    file,
    `BEGIN:VCALENDAR
BEGIN:VEVENT
UID:holiday-all-day
DTSTART;VALUE=DATE:${stamp}
DTEND;VALUE=DATE:${end}
SUMMARY:Campus holiday
END:VEVENT
BEGIN:VEVENT
UID:birthday-note
DTSTART;VALUE=DATE:${stamp}
DTEND;VALUE=DATE:${end}
TRANSP:TRANSPARENT
SUMMARY:Birthday
END:VEVENT
END:VCALENDAR`,
  );
  await page.goto("/");
  await page.getByRole("navigation", { name: "Main" }).first().getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('input[accept=".ics,text/calendar"]').setInputFiles(file);
  await page.getByRole("navigation", { name: "Main" }).first().getByRole("button", { name: "Today", exact: true }).click();
  await expect(page.getByText("Campus holiday")).toBeVisible();
  await expect(page.getByText("Birthday")).toBeVisible();
  await expect(page.getByText("Does not block time")).toBeVisible();
  await expect(page.getByText("Blocks the day")).toBeVisible();
});

test("day ribbon shows the schedule and names a moved task", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Day ribbon" })).toBeVisible();
  await expect(page.locator(".ribbon-legend")).toContainText("Fixed");
  await page.getByRole("button", { name: /One focused work block, / }).click();
  await expect(page.locator(".day-ribbon-readout")).toContainText("One focused work block");
  await page.getByRole("button", { name: "Lengthen One focused work block" }).click();
  await expect(page.locator(".shift-note")).toContainText("now starts at");
  await page.getByRole("button", { name: "Minimum day" }).click();
  await expect(page.getByRole("heading", { name: "Minimum day plan" })).toBeVisible();
  await expect(page.getByText("Minimum day keeps")).toBeVisible();
  await expect(page.locator(".day-ribbon-track").first()).toBeVisible();
});

test("quick capture adds a task and undo restores the day", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Add a task for today").fill("Call the clinic");
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.locator(".plan-row").filter({ hasText: "Call the clinic" })).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".plan-row").filter({ hasText: "Call the clinic" })).toHaveCount(0);
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(page.locator(".plan-row").filter({ hasText: "Call the clinic" })).toBeVisible();
});

test("today does not place unfinished work before the current time", async ({ page }) => {
  const afternoon = new Date();
  afternoon.setHours(15, 0, 0, 0);
  await page.clock.setFixedTime(afternoon);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect(page.locator(".ribbon-legend")).toContainText("Elapsed");
  const starts = await page.locator(".plan-row .category").allTextContents();
  for (const text of starts) {
    const match = text.match(/(\d+):(\d+)\s*(AM|PM)/);
    if (!match) continue;
    let hour = Number(match[1]) % 12;
    if (match[3] === "PM") hour += 12;
    expect(hour * 60 + Number(match[2])).toBeGreaterThanOrEqual(15 * 60);
  }
});

test("demo does not write the fictional schedule into local storage", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.getByText("fictional schedule")).toBeVisible();
  await page.getByRole("button", { name: "Minimum day", exact: true }).click();
  const stored = await page.evaluate(() => localStorage.getItem("lifeos_state_v4"));
  expect(stored).toBeNull();
});
