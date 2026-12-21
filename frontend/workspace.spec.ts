import { test, expect } from "@playwright/test";
import { zipSync, strToU8 } from "fflate";
test.use({ channel: process.env.CI ? "chromium" : "msedge" });
test("V3 navigation, CV parsing, portfolio, exports and RTL • isolated API fixtures", async ({
  page,
}) => {
  let profile: any = { work: [], versions: [] };
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname.slice(5);
    if (path === "details") profile = req.postDataJSON();
    const json =
      path === "profile"
        ? profile
        : path === "summary"
          ? {
              metrics: { records: 1, documented: 1 },
              queue: [],
              sources: [],
              system: {},
              email: "owner@example.invalid",
            }
          : path === "reports"
            ? [{ period: "snapshot", records: 1, id: 1 }]
            : [];
    await route.fulfill({ json });
  });
  await page.goto("http://127.0.0.1:4173");
  const nav = page.locator("aside button");
  await expect(nav).toHaveCount(11);
  for (let i = 0; i < 11; i++) {
    const name = await nav.nth(i).innerText();
    await nav.nth(i).click();
    await expect(page.locator("article h1")).toHaveText(name);
  }
  await nav.nth(2).click();
  await expect(page.getByText(/Public procurement/)).toBeVisible();
  await page.locator("article select").first().selectOption("prospects");
  await expect(page.getByText("Research prospects only")).toBeVisible();
  await nav.nth(5).click();
  const input = page.locator("input[type=file]");
  await input.setInputFiles({
    name: "sample.docx",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(
      zipSync({
        "word/document.xml": strToU8(
          '<w:document xmlns:w="urn:test"><w:p>Skills: Python</w:p></w:document>',
        ),
      }),
    ),
  });
  await expect(page.getByLabel("Confirm skills")).toHaveValue("Python");
  const pdf = await page.context().newPage();
  await pdf.setContent("<h1>Skills: React</h1>");
  const buffer = await pdf.pdf();
  await pdf.close();
  await input.setInputFiles({
    name: "sample.pdf",
    mimeType: "application/pdf",
    buffer,
  });
  await expect(page.getByLabel("Confirm skills").last()).toHaveValue("React");
  await page.getByText("Save and rescore").click();
  await expect.poll(() => profile.versions.length).toBe(2);
  await nav.nth(6).click();
  await page.getByText("Add project").click();
  await page.getByLabel("Project name").fill("Demo");
  await page.getByLabel("Description", { exact: true }).fill("Python");
  await page.getByText("Suggest technologies from description").click();
  await expect(page.getByLabel("Technologies used")).toHaveValue("Python");
  await page.getByText("Save and rescore").click();
  await expect.poll(() => profile.work.length).toBe(1);
  await page.getByText("Remove project").click();
  await page.getByText("Save and rescore").click();
  await expect.poll(() => profile.work.length).toBe(0);
  await nav.nth(8).click();
  const download = page.waitForEvent("download");
  await page.getByText("CSV").click();
  expect((await download).suggestedFilename()).toBe("radar-reports.csv");
  await page.setViewportSize({ width: 375, height: 720 });
  await page.getByText("العربية").click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByLabel("Menu").click();
  await nav.nth(0).click();
  await expect(page.locator("article h1")).toHaveText("نظرة عامة");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  expect(errors).toEqual([]);
});

test("Access, onboarding, reduced motion and Arabic on mobile", async ({
  page,
}) => {
  let signed = false,
    profile: any = {};
  await page.route("**/api/**", async (route) => {
    const r = route.request(),
      path = new URL(r.url()).pathname.slice(5);
    if (path === "auth/login") signed = true;
    if (path === "details") profile = r.postDataJSON();
    if (path === "auth/logout") signed = false;
    await route.fulfill({
      status: path === "summary" && !signed ? 401 : 200,
      json:
        path === "auth/options"
          ? { registration: true, google: true }
          : path === "summary"
            ? {
                tenant: true,
                personal: { ...profile, name: profile.fullName },
                metrics: {},
                system: {},
                queue: [],
                sources: [],
              }
            : path === "profile"
              ? profile
              : true,
    });
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1366, height: 850 });
  await page.goto("http://127.0.0.1:4173");
  await expect(page.locator(".google")).toBeVisible();
  await expect(page.locator(".sweep")).toHaveCSS("animation-name", "none");
  await page.screenshot({ path: "test-results/login.png" });
  await page.getByText("Create account", { exact: true }).click();
  await expect(page.getByText("Create your account")).toBeVisible();
  await page.screenshot({ path: "test-results/register.png" });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByText("العربية").click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await page.screenshot({ path: "test-results/arabic.png", fullPage: true });
  await page.getByText("English").click();
  await page.locator(".alternate").click();
  await page.getByLabel("Email address").fill("test@example.invalid");
  await page.locator("input[name=password]").fill(crypto.randomUUID());
  await page.locator(".primary").click();
  await page.getByLabel("Full name").fill("Example");
  await page.getByText("Save profile").click();
  await expect(page.locator("article h1")).toHaveText("Example · Overview");
  await page.getByLabel("Logout").click();
  await expect(page.getByText("Welcome back")).toBeVisible();
});

test("OAuth failure shows only the correlation reference", async ({ page }) => {
  const ref = crypto.randomUUID();
  await page.route("**/api/**", (route) =>
    route.fulfill({
      status: route.request().url().endsWith("/summary") ? 401 : 200,
      json: { google: true },
    }),
  );
  await page.goto("http://127.0.0.1:4173/#denied?ref=" + ref);
  await expect(page.locator("form h1")).toHaveText("Access denied");
  await expect(page.locator("bdi")).toHaveText(ref);
  await page.locator(".alternate").click();
  await expect(page.locator("bdi")).toHaveCount(0);
  await expect(page.locator(".google")).toBeVisible();
  await page.goto("http://127.0.0.1:4173/#link?ref=" + ref);
  await page.reload();
  await expect(page.locator("form h1")).toHaveText("Link your account");
  await expect(page.locator("bdi")).toHaveText(ref);
});
