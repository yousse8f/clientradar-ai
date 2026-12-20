import { test, expect } from "@playwright/test";
test.use({ channel: process.env.CI ? "chromium" : "msedge" });
test("owner dashboard", async ({ page }) => {
  await page.goto("http://127.0.0.1:8793");
  await page.locator("[name=password]").fill(process.env.INITIAL_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  const nav = page.locator("aside button");
  await expect(nav).toHaveCount(20);
  for (let i = 0; i < 20; i++) {
    const label = (await nav.nth(i).innerText()).trim();
    await nav.nth(i).click();
    await expect(page.locator("article h1")).toHaveText(label);
    await expect(page.getByText("Loading records…")).toHaveCount(0);
  }
  await page.getByText("AI Control Center", { exact: true }).click();
  await page.getByText("Test inference", { exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Select a provider");
  await page.getByText("Professional Profile").click();
  await page.locator("[name=experience]").fill("Testing");
  await page.getByText("Save", { exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByText("Daily Reports").click();
  await page.getByText("daily", { exact: true }).click();
  await expect(page.locator("summary")).toContainText("daily");
  await page.getByText("العربية").click();
  await expect(page.locator(".shell")).toHaveAttribute("dir", "rtl");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("article")).toBeVisible();
  await page.getByLabel("Logout").click();
  await expect(page.locator("[name=password]")).toBeVisible();
});
