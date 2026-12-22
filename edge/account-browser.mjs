// Optional local integration, invoked only inside the disposable Postgres test.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const { chromium } = createRequire(
  new URL("../frontend/package.json", import.meta.url),
)("@playwright/test");
export async function browserAccount(dispatch) {
  const browser = await chromium.launch({ channel: "msedge" });
  let chain = Promise.resolve();
  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", async (r) => {
      const req = r.request(),
        url = new URL(req.url());
      if (url.origin !== "http://127.0.0.1") return r.abort();
      if (!url.pathname.startsWith("/api/")) {
        const name =
          url.pathname === "/" ? "index.html" : url.pathname.slice(1);
        if (!/^(assets\/)?[\w.-]+$/.test(name)) return r.abort();
        return r.fulfill({
          path: fileURLToPath(
            new URL("../frontend/dist/" + name, import.meta.url),
          ),
        });
      }
      chain = chain.then(async () => {
        const response = await dispatch(
          url.pathname.slice(5) + url.search,
          req.postDataJSON() || undefined,
        );
        if (!response.ok) errors.push(url.pathname + ":" + response.status);
        await r.fulfill({
          status: response.status,
          body: await response.text(),
          contentType: "application/json",
        });
      });
      return chain;
    });
    const nav = (i) => page.locator('aside [data-nav="' + i + '"]').click();
    await page.goto("http://127.0.0.1");
    await nav(10);
    await page.getByLabel("Full name").fill("Local Tester");
    await page.getByText("Save changes").click();
    await page.locator("footer").getByText("Local Tester").waitFor();
    const image = await page.locator(".mark").first().screenshot();
    await page
      .locator(".portrait input")
      .setInputFiles({
        name: "local.png",
        mimeType: "image/png",
        buffer: image,
      });
    await page.locator(".portrait img").waitFor();
    await page.locator(".accountLayout nav").getByText("Notifications").click();
    await page.getByRole("switch").first().uncheck();
    await page.locator("#appearance").click();
    await page.locator("[data-theme=light]").click();
    await page.waitForLoadState("networkidle");
    await page.reload();
    await nav(10);
    await page.locator(".portrait img").waitFor();
    assert.equal(
      await page.locator("html").evaluate((e) => e.classList.contains("dark")),
      false,
    );
    await page.locator(".accountLayout nav").getByText("Notifications").click();
    assert.ok(!(await page.getByRole("switch").first().isChecked()));
    await nav(6);
    await page.getByText("Add project").click();
    await page.getByLabel("Project name").fill("Delta");
    await page.getByText("Save and rescore").click();
    await page
      .locator(".projects section")
      .filter({ hasText: "Delta" })
      .getByLabel("Edit project")
      .click();
    await page.getByLabel("Project name").fill("Delta II");
    await page.getByLabel("Responsibilities").fill("API design");
    await page.getByLabel("Evidence of your work").fill("Integration suite");
    await page.getByText("Save and rescore").click();
    await page.getByText("Delta II", { exact: true }).waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "Browser → API → Postgres profile, avatar, preference reload and project create/edit passed",
    );
  } finally {
    await chain;
    await browser.close();
  }
}
