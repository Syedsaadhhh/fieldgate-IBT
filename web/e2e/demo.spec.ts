import { test, expect } from "@playwright/test";

test.use({
  viewport: { width: 1600, height: 900 },
  video: { mode: "on", size: { width: 1600, height: 900 } },
});

test("demo walkthrough", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("./", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Address hijack" })).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(5000);
  await page.getByRole("slider", { name: "Replay position" }).focus();
  await page.keyboard.press("Home");
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Play replay" }).click();
  await page.waitForTimeout(2600);
  await page.keyboard.press("s");
  await page.waitForTimeout(2600);
  await page.keyboard.press("4");
  await page.waitForTimeout(4200);
  await page.keyboard.press("8");
  await page.waitForTimeout(5200);
  await page.keyboard.press("p");
  await page.waitForTimeout(4000);
  await page.keyboard.press("p");
  await page.getByRole("link", { name: "Evidence" }).click();
  await expect(page.getByRole("heading", { name: /Evidence, not adjectives/ })).toBeVisible();
  await page.waitForTimeout(4500);
  await page.getByRole("link", { name: "About" }).click();
  await page.waitForTimeout(3500);
});
