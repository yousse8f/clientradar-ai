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
  const nav = (i: number) => page.locator('aside [data-nav="' + i + '"]');
  await expect(page.locator("aside [data-nav]")).toHaveCount(15);
  for (let i = 0; i < 15; i++) {
    const name = await nav(i).innerText();
    await nav(i).click();
    await expect(page.locator("article h1")).toHaveText(name);
  }
  await nav(2).click();
  await expect(page.getByText(/Public procurement/)).toBeVisible();
  await page.locator("article select").first().selectOption("prospects");
  await expect(page.getByText("Research prospects only")).toBeVisible();
  await nav(5).click();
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
  await nav(6).click();
  await page.getByText("Add project").click();
  await page.getByLabel("Project name").fill("Demo");
  await page.getByLabel("Description", { exact: true }).fill("Python");
  await page.getByText("Suggest technologies from description").click();
  await expect(page.getByLabel("Technologies used")).toHaveValue("Python");
  await page.getByText("Save and rescore").click();
  await expect.poll(() => profile.work.length).toBe(1);
  await page.getByLabel("Edit project").click();
  await page.getByText("Remove project").click();
  await page.getByText("Delete project", { exact: true }).click();
  await expect.poll(() => profile.work.length).toBe(0);
  await nav(8).click();
  const download = page.waitForEvent("download");
  await page.getByText("CSV").click();
  expect((await download).suggestedFilename()).toBe("radar-reports.csv");
  await page.setViewportSize({ width: 375, height: 720 });
  await page.locator("#language").click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByLabel("Menu").click();
  await page.locator('.drawer [data-nav="0"]').click();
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
  await expect(page.locator(".atlas")).toHaveCSS("animation-name", "none");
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
  await expect(page.locator("article h1")).toHaveText("Overview");
  await page.locator("#account-menu").click();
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

test("Responsive shell in English and Arabic across six breakpoints", async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const summary = {
    email: "example@example.invalid",
    personal: { onboarded: true, name: "Example" },
    metrics: { records: 0, pending: 0 },
    system: { calls: 0, slots: 0 },
    queue: [],
    sources: [],
    preferences: {},
    features: { discoveryLimit: 4, aiLimit: 3 },
  };
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json =
      path === "/api/summary"
        ? summary
        : path === "/api/profile"
          ? { work: [], versions: [] }
          : path === "/api/account"
            ? { sessions: [], activity: [] }
            : path === "/api/account/preferences"
              ? Object.assign(
                  summary.preferences,
                  route.request().postDataJSON(),
                )
              : [];
    return route.fulfill({ json });
  });
  await page.goto("http://127.0.0.1:4173");
  await page.locator("article").waitFor();
  const fit = async (k: string) =>
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
      k,
    ).toBeLessThanOrEqual(1);
  for (const width of [360, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 810 });
    for (const dir of ["ltr", "rtl"]) {
      if ((await page.locator("html").getAttribute("dir")) !== dir)
        await page.locator("#language").click();
      await expect(page.locator("html")).toHaveAttribute("dir", dir);
      const label = width + " " + dir;
      await page.locator("#account-menu").click();
      await fit(label + " dropdown");
      await page.keyboard.press("Escape");
      await page.keyboard.press("Control+k");
      await expect(page.locator("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      for (const i of [0, 1, 11, 2, 3, 4, 5, 6, 7, 12, 13, 14, 8, 9, 10]) {
        if (width <= 900)
          await page.getByLabel("Menu", { exact: true }).click();
        await page
          .locator(
            (width <= 900 ? ".drawer" : "aside") + ' [data-nav="' + i + '"]',
          )
          .click();
        await page.locator("article h1").waitFor();
        await fit(label + " page " + i);
      }
      for (const btn of await page.locator(".accountLayout nav button").all()) {
        await btn.click();
        await fit(label + " settings");
      }
    }
  }
  expect(errors).toEqual([]);
});

test("Master CV review, validated DOCX and bilingual workspace help", async ({
  page,
}) => {
  const evidenceText = "Python service development";
  let revisions: any[] = [];
  let claims: any[] = [];
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.slice(5);
    const summary = {
      tenant: true,
      personal: { onboarded: true, name: "Fixture" },
      email: "fixture@example.invalid",
      metrics: { records: 0 },
      system: {},
      queue: [],
      sources: [],
      preferences: {},
      features: { cv: true },
    };
    let json: any =
      path === "summary"
        ? summary
        : path === "profile"
          ? { work: [], versions: [], title: "Backend Engineer" }
          : [];
    if (path === "cv/revisions") {
      if (request.method() === "POST") {
        revisions = [
          {
            id: "r",
            filename: "fixture.txt",
            document: request.postDataJSON().text,
          },
        ];
        json = { id: "r" };
      } else json = revisions;
    }
    if (path === "cv/claims") {
      if (request.method() === "POST") {
        expect(request.postDataJSON()).toMatchObject({
          revision: "r",
          start: 1,
          length: evidenceText.length,
        });
        claims = [
          {
            id: "c",
            revision: "r",
            evidence: evidenceText,
            kind: "employment",
          },
        ];
        json = { id: "c" };
      } else json = claims;
    }
    await route.fulfill({ json });
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("http://127.0.0.1:4173");
  await page.locator('aside [data-nav="5"]').click();
  await page
    .getByLabel("Save a master revision", { exact: false })
    .setInputFiles({
      name: "fixture.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(evidenceText),
    });
  await page.getByRole("button", { name: "Confirm this claim" }).click();
  await page.getByRole("checkbox", { name: evidenceText }).check();
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download reviewed selection as DOCX" })
    .click();
  expect((await download).suggestedFilename()).toBe("resume.docx");
  await expect(
    page.getByText("DOCX downloaded. Text extraction verified."),
  ).toBeVisible();
  for (const width of [1440, 360]) {
    await page.setViewportSize({ width, height: 850 });
    for (const dir of ["ltr", "rtl"]) {
      if ((await page.locator("html").getAttribute("dir")) !== dir)
        await page.locator("#language").click();
      await page.locator(".workspace-help").click();
      await expect(page.locator("dialog[open]")).toBeVisible();
      await page
        .locator("dialog[open]")
        .getByRole("textbox")
        .fill(dir === "ltr" ? "profile" : "سيرة");
      await page.locator("dialog[open] form button").click();
      await expect(page.locator("dialog[open] [role=status]")).toBeVisible();
      await page.screenshot({
        path: `test-results/acceptance-help-${width}-${dir}.png`,
        animations: "disabled",
      });
      await page.keyboard.press("Escape");
      await expect(page.locator(".workspace-help")).toBeFocused();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
  }
});

test("Regional company directory, support and approved resume workflow", async ({
  page,
}) => {
  const listing = {
    id: 1,
    name: "Fixture Labs",
    title: "Backend role",
    location: "Worldwide",
    url: "https://example.invalid/job",
    status: "New",
    decision: "Candidate",
    fit: {
      score: 50,
      eligibility: "pass",
      kind: "employment",
      confidence: "Documented",
      points: {
        core: 50,
        experience: 0,
        preferred: 0,
        preferences: 0,
        industry: 0,
      },
      have: ["Python"],
      missing: [],
      projects: [],
      reasons: [],
    },
  };
  const claim = {
    id: "claim",
    evidence: "Implemented Python test fixtures.",
    kind: "project",
  };
  let version: any;
  let draft: any = null;
  let composeUrl = "";
  await page.context().route("https://mail.google.com/**", async (route) => {
    composeUrl = route.request().url();
    await route.fulfill({
      contentType: "text/html",
      body: "<title>Isolated compose fixture</title>",
    });
  });
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.slice(5);
    let json: any = [];
    if (path === "summary")
      json = {
        tenant: true,
        personal: { onboarded: true, name: "Fixture" },
        metrics: {jobs:2,review:3},
        system: {},
        preferences: {},
        queue: [],
        sources: [],
        features: { cv: true, startup: true, remote: true },
        intelligence: {
          observed:"2026-12-22T09:00:00Z",registry_recent:4,verified_employers:6,active:12,
          published_contacts:2,verified_mailboxes:0,resumes:3,outreach_drafts:1,reported_sent:0,ai_success:1,reserved:1,
        },
      };
    if (path === "discovery/companies")
      json = {
        companies: [
          {
            entity: "Q1",
            name: "Fixture Labs",
            region: "CA",
            country: "Q16",
            website: "https://example.invalid",
            source: "https://example.invalid/source",
            founded: 2020,
            startup_evidence: false,
            active_jobs: 1,
          },
        ],
        coverage: [{ region: "CA", companies: 1, countries: 1 }],
        latest: null,
      };
    if (
      path === "list" &&
      new URL(req.url()).searchParams.get("view") === "jobs"
    )
      json = [listing];
    if (path === "cv/claims") json = [claim];
    if (path === "outreach/1") {
      if (req.method() === "POST") {
        const data = req.postDataJSON();
        if (data.action === "save") {
          draft = { subject: data.subject, body: data.body, revision: 1 };
          json = { revision: 1 };
        } else if (data.action === "opened") {
          draft.opened = "2026-12-22T12:30:00Z";
          json = { opened: draft.opened, self_reported_sent: null };
        }
      } else json = draft;
    }
    if (path === "resumes/1") {
      if (req.method() === "POST") {
        const body = req.postDataJSON();
        if (body.action === "create") {
          expect(body.claims).toEqual(["claim"]);
          version = {
            id: "version",
            facts: [claim],
            title: "Backend role",
            assessment: {
              known: true,
              covered: ["Python"],
              required: ["Python"],
              missing: [],
            },
            created: "2026-12-22T12:00:00Z",
            current: true,
          };
        } else version.approved = "2026-12-22T12:01:00Z";
        json = { id: "version" };
      } else
        json = {
          job: {
            title: listing.title,
            url: listing.url,
            requirements: "Python required.",
          },
          versions: version ? [version] : [],
        };
    }
    if (path === "support" && req.method() === "POST")
      json = { id: "support-fixture" };
    await route.fulfill({ json });
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("http://127.0.0.1:4173");
  await expect(page.getByRole("heading",{name:"Discovery and workspace metrics"})).toBeVisible();
  await expect(page.getByText("Provider-confirmed sends",{exact:true})).toBeVisible();
  await page.screenshot({path:"test-results/intelligence-overview-ltr.png",animations:"disabled"});
  await page.locator('aside [data-nav="11"]').click();
  await expect(page.getByRole("link", { name: "Fixture Labs" })).toBeVisible();
  await page.getByLabel("Region").selectOption("CA");
  await expect(page.getByText("1 fresh listings in ClientRadar")).toBeVisible();
  await page.screenshot({
    path: "test-results/product-directory-ltr.png",
    animations: "disabled",
  });
  await page.locator('aside [data-nav="3"]').click();
  await page.getByText("Resume Studio", { exact: true }).click();
  await page.getByRole("checkbox", { name: claim.evidence }).check();
  await page
    .getByRole("button", { name: "Create version from selected facts" })
    .click();
  await page.getByRole("button", { name: "Approve reviewed version" }).click();
  await expect(
    page.getByRole("button", { name: "Download DOCX" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Prepare outreach draft" }).click();
  await page.getByLabel("Subject", { exact: true }).fill("Fixture application");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page.getByText("Draft saved.", { exact: true })).toBeVisible();
  const opened = page.context().waitForEvent("page");
  await page.getByRole("link", { name: "Open Gmail compose" }).click();
  const compose = await opened;
  await compose.waitForLoadState();
  await expect.poll(() => composeUrl).toContain("su=Fixture+application");
  await compose.close();
  await expect(
    page.getByText("Gmail compose opened.", { exact: true }),
  ).toBeVisible();
  expect(draft.self_reported_sent).toBeUndefined();
  await page.screenshot({
    path: "test-results/product-resume-ltr.png",
    animations: "disabled",
  });
  await page.locator('aside [data-nav="15"]').click();
  await page.getByLabel("Description").fill("Synthetic support request");
  await page.getByRole("button", { name: "Submit request" }).click();
  await expect(page.getByRole("status")).toHaveText(/support-fixture/);
  await page.setViewportSize({ width: 360, height: 850 });
  await page.locator("#language").click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.screenshot({
    path: "test-results/product-support-rtl.png",
    animations: "disabled",
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await page.emulateMedia({reducedMotion:"reduce",colorScheme:"dark"});
  await page.getByRole("button",{name:"Menu",exact:true}).click();
  await page.locator('.drawer [data-nav="0"]').click();
  await expect(page.getByRole("heading",{name:"مؤشرات الاكتشاف ومساحة العمل"})).toBeVisible();
  await page.screenshot({path:"test-results/intelligence-overview-rtl.png",animations:"disabled"});
});
