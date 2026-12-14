import { test, expect } from "@playwright/test";
test.use({ channel: process.env.CI ? "chromium" : "msedge" });
test("owner dashboard", async ({ page }) => {
  await page.goto("http://127.0.0.1:8793");
  await page.locator("[name=password]").fill(process.env.INITIAL_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await page.getByText("Professional Profile").click();
  await page.locator("[name=experience]").fill("Testing");
  await page.getByText("Save", { exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByText("Daily Reports").click();
  await page.getByText("daily", { exact: true }).click();
  await expect(page.locator("summary")).toContainText("daily");
  await page.getByText("العربية").click();
  await expect(page.locator(".shell")).toHaveAttribute("dir", "rtl");
  await page.getByLabel("Logout").click();
  await expect(page.locator("[name=password]")).toBeVisible();
});
