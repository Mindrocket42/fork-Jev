/* Optional browser verification: run the offline server, install Playwright,
 * then node scripts/smoke_lesson_browser.cjs. See README for the app URL. */
const assert = require("node:assert/strict");
const { chromium } = require(process.env.JEV_PLAYWRIGHT_MODULE || "playwright");
const base = process.env.JEV_TEST_URL || "http://127.0.0.1:7872";
const ids = ["noul", "choice", "score", "box", "fanout", "gate", "jagged", "guardrail", "route", "cost"];

async function main() {
  const executablePath = process.env.JEV_CHROMIUM_MODULE
    ? await require(process.env.JEV_CHROMIUM_MODULE).executablePath()
    : process.env.JEV_CHROMIUM;
  const browser = await chromium.launch({ executablePath });
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 880 } });
    const errors = [], network = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("request", r => network.push([r.method(), r.url()]));
    await page.goto(base);
    await page.getByRole("link", { name: /Start the interactive lessons/ }).click();
    const lessons = page.locator("#lessons button"), choices = page.locator("#choices button");
    const examples = page.locator("#examples button"), visual = page.locator("#visual");
    await choices.first().waitFor();
    assert.equal(await lessons.count(), ids.length);
    let cases = 0;
    for (let i = 0; i < ids.length; i++) {
      await lessons.nth(i).click();
      assert.equal(await examples.count(), 2);
      for (let j = 0; j < 2; j++) {
        await examples.nth(j).click();
        assert.equal(await choices.count(), 3);
        await choices.first().click();
        assert(await page.locator("#feedback").isVisible());
        assert.equal(await page.locator("#choices button[data-result=correct]").count(), 1);
        assert(await visual.locator(".node").count() >= 3);
        cases++;
      }
    }
    await page.reload();
    assert.match(await page.locator("#progress-text").textContent(), /10 of 10/);
    assert(await page.locator("#generate").isDisabled());
    assert.match(await page.locator("#builder-status").textContent(), /disabled/i);
    assert(network.every(([method,url]) => url.startsWith(base)
      && (method !== "POST" || ["/api/cost/estimate","/api/policy/ticket"].includes(new URL(url).pathname))), JSON.stringify(network));

    await page.goto(base + "/learn?lesson=fanout#lesson");
    await choices.first().click();
    const readout = page.locator(".readout"), original = await readout.textContent();
    await page.getByLabel(/Share one request/).uncheck();
    assert.notEqual(await readout.textContent(), original);
    if (process.env.JEV_TEST_SHOTS) {
      await page.screenshot({ path: process.env.JEV_TEST_SHOTS + "/jev-atelier-desktop.png", fullPage: true });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base + "/learn?lesson=box#lesson");
    await choices.first().click();
    const box = page.locator(".box-marker");
    assert(await box.isVisible());
    await page.getByLabel("Trace normalized coordinates").uncheck();
    assert(!await box.isVisible());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    if (process.env.JEV_TEST_SHOTS) {
      await page.screenshot({ path: process.env.JEV_TEST_SHOTS + "/jev-atelier-mobile.png", fullPage: true });
    }

    await page.route("**/api/lesson-builder/status", r => r.fulfill({ json: { enabled: true, model: "fixture-model", requires_access_token: true } }));
    await page.route("**/api/lesson-builder/generate", r => {
      assert.equal(r.request().headers().authorization, "Bearer demo-access-token");
      assert.equal(r.request().postDataJSON().confirm_paid, true);
      return r.fulfill({
        json: { title: "Synthetic tour", cases: ids.map(lesson => ({
          lesson, title: "Test " + lesson, state: "A fictional note proposes Friday.", question: "What is supported?",
          choices: ["Confirm it", "Only a proposal", "Nothing"], answer: 1, explanation: "A proposal is not a confirmation.",
          visual: { nodes: [{label: "Source", value: "Fictional note"}, {label: "Judgment", value: "Proposal"}, {label: "Action", value: "Hold"}] }
        })) }
      });
    });
    await page.goto(base + "/learn#custom");
    await page.getByLabel(/Use case/).fill("Triage a fictional workshop inbox.");
    await page.getByLabel("Workshop access token").fill("demo-access-token");
    await page.getByLabel(/may be billed/).check();
    await page.getByRole("button", { name: "Generate lesson pack" }).click();
    await page.getByRole("status").filter({ hasText: "Pack ready: Synthetic tour" }).waitFor();
    await choices.nth(1).click();
    assert.match(await page.locator("#feedback").textContent(), /You got it/);
    assert.equal(await visual.locator(".node").count(), 3);
    assert.match(await visual.textContent(), /Fictional note/);
    assert.equal(await page.locator("#token").inputValue(), "");
    await page.getByRole("button", { name: "Next lesson" }).click();
    assert.match(await page.locator("#case-title").textContent(), /Test choice/);
    assert.deepEqual(errors, []);
    console.log("Browser passed: " + cases + " offline cases, mobile Box, fan-out controls, persistence, and mocked custom tour.");
  } finally {
    await browser.close();
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
