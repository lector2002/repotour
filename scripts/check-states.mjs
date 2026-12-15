import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:4000";
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

const results = [];
function record(name, pass, detail) {
  results.push({ name, pass });
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

async function withPage(browser, viewport, run) {
  const page = await browser.newPage({ viewport });
  try {
    await run(page);
  } finally {
    await page.close();
  }
}

function channels(color) {
  return (color.match(/\d+(?:\.\d+)?/g) ?? []).slice(0, 3).map(Number);
}

async function checkNotFoundPage(browser, viewport, label) {
  await withPage(browser, viewport, async (page) => {
    await page.goto(`${BASE}/nope/page`, { waitUntil: "domcontentloaded" });
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    record(`${label} /nope/page: body background is dark`, channels(bg).length === 3 && channels(bg).every((c) => c < 40), bg);
    const home = page.locator('a[href="/"]').first();
    record(`${label} /nope/page: a link to / is visible`, await home.isVisible().catch(() => false));
  });
}

async function checkMissingRepo(browser, viewport, label) {
  await withPage(browser, viewport, async (page) => {
    await page.goto(`${BASE}/tour/lector2002/this-repo-does-not-exist-zz9`, { waitUntil: "domcontentloaded" });
    const heading = page.getByRole("heading", { name: "We could not open this repo" });
    const shown = await heading
      .waitFor({ state: "visible", timeout: 20000 })
      .then(() => true)
      .catch(() => false);
    record(`${label} missing repo: heading within 20 s`, shown);

    const value = await page.getByLabel("GitHub repository").inputValue().catch(() => "");
    record(`${label} missing repo: form holds owner/repo`, value === "lector2002/this-repo-does-not-exist-zz9", value);

    const links = await page
      .locator('a[href^="/tour/"]')
      .evaluateAll((nodes) => nodes.filter((node) => node.getBoundingClientRect().width > 0).length);
    record(`${label} missing repo: 3+ tour links`, links >= 3, `${links} links`);

    const waiting = await page.getByText("Waiting for the first event").count();
    record(`${label} missing repo: no waiting text`, waiting === 0, `${waiting} matches`);
  });
}

const CAP_BODY =
  'event: error\ndata: {"message":"Nexus usage limit reached. Try again in 90 min.","kind":"cap"}\n\n';

async function checkCap(browser, viewport, label) {
  await withPage(browser, viewport, async (page) => {
    await page.route("**/api/analyze**", (route) =>
      route.fulfill({
        status: 200,
        headers: { "content-type": "text/event-stream", "cache-control": "no-cache" },
        body: CAP_BODY,
      }),
    );
    await page.goto(`${BASE}/tour/foo/bar?analyze=1`, { waitUntil: "domcontentloaded" });
    const heading = page.getByRole("heading", { name: "Nexus is at its usage limit" });
    const shown = await heading
      .waitFor({ state: "visible", timeout: 15000 })
      .then(() => true)
      .catch(() => false);
    record(`${label} cap: heading visible`, shown);
    const link = page.locator('a[href="/tour/expressjs/express"]').first();
    record(`${label} cap: express tour link visible`, await link.isVisible().catch(() => false));
  });
}

async function checkLoading(browser, viewport, label) {
  await withPage(browser, viewport, async (page) => {
    await page.route("**/api/tour**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      await route.continue();
    });
    const started = Date.now();
    await page.goto(`${BASE}/tour/expressjs/express`, { waitUntil: "domcontentloaded" });
    const skeleton = await page
      .waitForSelector("[data-tour-skeleton]", { state: "visible", timeout: 1000 })
      .then(() => true)
      .catch(() => false);
    record(`${label} loading: skeleton within 1 s`, skeleton, `${Date.now() - started} ms`);

    const map = await page
      .waitForSelector("[data-tour-map] .react-flow__node", { state: "visible", timeout: 30000 })
      .then(() => true)
      .catch(() => false);
    record(`${label} loading: the map follows`, map);
  });
}

async function checkRunning(browser, viewport, label) {
  await withPage(browser, viewport, async (page) => {
    await page.route("**/api/analyze**", () => undefined);
    await page.goto(`${BASE}/tour/expressjs/express?analyze=1`, { waitUntil: "domcontentloaded" });
    const stage = page.locator("li[data-stage]", { hasText: "Read files" }).first();
    const shown = await stage
      .waitFor({ state: "visible", timeout: 15000 })
      .then(() => true)
      .catch(() => false);
    record(`${label} running: stage 01 Read files visible`, shown);
    const zero = await page.getByText("0 / ?").count();
    record(`${label} running: no "0 / ?" text`, zero === 0, `${zero} matches`);
  });
}

async function checkBadUrl(browser, viewport, label) {
  await withPage(browser, viewport, async (page) => {
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    const input = page.getByLabel("GitHub repository");
    await input.fill("not a repo");
    await page.getByRole("button", { name: "Start tour" }).click();
    await page
      .waitForFunction(() => document.querySelector("#repo-input")?.getAttribute("aria-invalid") === "true", null, {
        timeout: 3000,
      })
      .catch(() => undefined);
    const invalid = await input.getAttribute("aria-invalid");
    record(`${label} bad URL: input is aria-invalid`, invalid === "true", String(invalid));
    const color = await page
      .locator("#repo-input-message")
      .evaluate((node) => getComputedStyle(node).color)
      .catch(() => "");
    const rgb = channels(color);
    const isError = rgb.length === 3 && Math.abs(rgb[0] - 248) <= 2 && Math.abs(rgb[1] - 113) <= 2 && Math.abs(rgb[2] - 113) <= 2;
    record(`${label} bad URL: message uses the error colour`, isError, color);
  });
}

async function checkOpenTour(browser, viewport, label) {
  await withPage(browser, viewport, async (page) => {
    await page.goto(`${BASE}/tour/expressjs/express?analyze=1`, { waitUntil: "domcontentloaded" });
    const done = await page
      .waitForSelector('[data-analysis-status="done"]', { timeout: 30000 })
      .then(() => true)
      .catch(() => false);
    const open = page.getByRole("button", { name: "Open the tour", exact: true });
    const shown = await open
      .waitFor({ state: "visible", timeout: 5000 })
      .then(() => true)
      .catch(() => false);
    const box = shown ? await open.boundingBox().catch(() => null) : null;
    const inView =
      Boolean(box) &&
      box.x >= 0 &&
      box.y >= 0 &&
      box.x + box.width <= viewport.width + 1 &&
      box.y + box.height <= viewport.height + 1;
    record(
      `${label} analysis done: Open the tour is inside the viewport without scrolling`,
      done && shown && inView,
      box
        ? `at ${Math.round(box.x)},${Math.round(box.y)} ${Math.round(box.width)}x${Math.round(box.height)}`
        : `done=${done} shown=${shown}`,
    );
  });
}

async function checkPhoneOverflow(browser) {
  await withPage(browser, PHONE, async (page) => {
    await page.goto(`${BASE}/tour/expressjs/express?analyze=1`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(5000);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    record("phone analysis: no horizontal page overflow", overflow <= 1, `${overflow} px`);

    const wide = await page.$$eval("[data-nexus-event]", (nodes) =>
      nodes.filter((node) => node.scrollWidth > node.clientWidth + 1).length,
    );
    record("phone analysis: no clipped event rows", wide === 0, `${wide} rows clipped`);
  });
}

const browser = await chromium.launch();
try {
  for (const [viewport, label] of [
    [DESKTOP, "desktop"],
    [PHONE, "phone"],
  ]) {
    await checkNotFoundPage(browser, viewport, label);
    await checkMissingRepo(browser, viewport, label);
    await checkCap(browser, viewport, label);
    await checkLoading(browser, viewport, label);
    await checkRunning(browser, viewport, label);
    await checkOpenTour(browser, viewport, label);
    await checkBadUrl(browser, viewport, label);
  }
  await checkPhoneOverflow(browser);
} finally {
  await browser.close();
}

const failed = results.filter((entry) => !entry.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length > 0) {
  console.log(`FAILED: ${failed.map((entry) => entry.name).join("; ")}`);
  process.exit(1);
}
