import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 30000,
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.02 },
  },
  projects: [
    { name: "chromium", use: { channel: "chrome" } },
    { name: "firefox", use: { browserName: "firefox" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
  use: {
    baseURL: "http://127.0.0.1:4317",
    headless: true,
  },
  webServer: {
    command: "npx next dev -H 127.0.0.1 -p 4317",
    url: "http://127.0.0.1:4317",
    reuseExistingServer: true,
    timeout: 120000,
  },
});
