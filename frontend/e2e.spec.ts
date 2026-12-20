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
  await nav.nth(2).click();
  await page.getByRole("button", { name: "Lab fixture" }).click();
  await expect(page.locator("tbody tr")).toHaveCount(50);
  await page.getByText("Next", { exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(5);
  await page.getByRole("searchbox").fill("Firmware");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.getByRole("button", { name: "Firmware engineer" }).click();
  await expect(page.getByText("Missing", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Evidence", exact: true }).click();
  await expect(page.locator("pre")).toContainText("device drivers");
  await page.screenshot({ path: "test-results/match.png", fullPage: true });
  await page.getByLabel("Notes").fill("Manual review");
  await page.getByText("Save", { exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByText("AI Control Center", { exact: true }).click();
  await page.getByText("Test inference", { exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Select a provider");
  await page.getByText("Professional Profile").click();
  await page.locator("[name=experience]").fill("Testing");
  await page.getByText("Save", { exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByLabel("Professional title").fill("Backend engineer");
  await page.getByLabel("Can work remotely").selectOption("yes");
  await page.getByText("Save and rescore").click();
  await expect(page.getByText("Saved and rescored")).toBeVisible();
  await nav.nth(12).click();
  await page.getByText("Add project").click();
  await page.getByLabel("Project name").fill("Telemetry");
  await page
    .getByLabel("Your responsibilities")
    .fill("Developed Python services");
  await page.getByLabel("Evidence of your work").fill("Integration tests");
  await page.getByText("Suggest technologies from description").click();
  await expect(page.getByLabel("Technologies used")).toHaveValue("Python");
  await page.getByText("Save and rescore").click();
  await expect(page.getByText("Saved and rescored")).toBeVisible();
  await page.screenshot({ path: "test-results/portfolio.png", fullPage: true });
  await nav.nth(11).click();
  await expect(page.getByLabel("Professional title")).toHaveValue(
    "Backend engineer",
  );
  await nav.nth(12).click();
  await expect(page.getByLabel("Project name")).toHaveValue("Telemetry");
  await page.getByText("Remove project").click();
  await page.getByText("Save and rescore").click();
  await expect(page.getByText("Saved and rescored")).toBeVisible();
  await page.getByText("Daily Reports").click();
  await page.getByText("daily", { exact: true }).click();
  await expect(page.locator("summary")).toContainText("daily");
  await page.getByText("العربية").click();
  await expect(page.locator(".shell")).toHaveAttribute("dir", "rtl");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("article")).toBeVisible();
  await expect(page.locator("aside")).toHaveCount(0);
  await page.screenshot({ path: "test-results/mobile-ar.png", fullPage: true });
  await page.getByLabel("Logout").click();
  await expect(page.locator("[name=password]")).toBeVisible();
});
