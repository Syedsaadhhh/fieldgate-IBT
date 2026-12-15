import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  reporter: "list",
  use: {
    baseURL: process.env.SHOT_BASE_URL ?? "https://syedsaadhhh.github.io/fieldgate-IBT/",
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    channel: "chrome",
  },
});
