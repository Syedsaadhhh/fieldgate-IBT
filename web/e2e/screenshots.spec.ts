import { test, expect } from "@playwright/test";

async function settle(page: import("@playwright/test").Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
}

test("console at 1920x1080", async ({ page }) => {
  await page.goto("./", { waitUntil: "networkidle" });
  await expect(page.getByText("SAFE STOP LATCHED")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "Address hijack" })).toBeVisible();
  await settle(page);
  await page.screenshot({ path: "../docs/screenshots/console.png" });
});

test("evidence at 1920x1080", async ({ page }) => {
  await page.goto("evidence", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading").first()).toBeVisible({ timeout: 20_000 });
  await settle(page);
  await page.screenshot({ path: "../docs/screenshots/evidence.png" });
});

test("about at 1920x1080", async ({ page }) => {
  await page.goto("about", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading").first()).toBeVisible({ timeout: 20_000 });
  await settle(page);
  await page.screenshot({ path: "../docs/screenshots/about.png" });
});

test("scenario drawer at 1920x1080", async ({ page }) => {
  await page.goto("./", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Address hijack" })).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press("s");
  await expect(page.getByRole("heading", { name: "Eight ways the tractor can be lied to" })).toBeVisible();
  await settle(page);
  await page.screenshot({ path: "../docs/screenshots/scenarios.png" });
});
