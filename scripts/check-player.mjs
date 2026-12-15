import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:4000";
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

const results = [];
function record(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

async function waitForTour(page) {
  await page.waitForSelector("[data-tour-map] .react-flow__node", { timeout: 45000 });
  await page.waitForTimeout(2200);
}

async function mapAndNode(page, viewport) {
  const map = await page.locator("[data-tour-map]").boundingBox();
  const active = await page
    .locator("[data-tour-map] .react-flow__node[data-id] [data-active='true']")
    .first()
    .boundingBox();
  const nodeEl = await page.locator("[data-tour-map] .react-flow__node[data-id]").first().boundingBox();
  return { map, active, nodeEl, viewport };
}

async function checkDesktop(browser, step) {
  const page = await browser.newPage({ viewport: DESKTOP });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${BASE}/tour/expressjs/express?step=${step}`, { waitUntil: "domcontentloaded" });
  await waitForTour(page);

  const { map, active } = await mapAndNode(page, DESKTOP);
  record(
    `desktop step ${step}: map width > 700px`,
    Boolean(map && map.width > 700),
    map ? `${Math.round(map.width)}x${Math.round(map.height)}` : "map missing",
  );

  const activeInView =
    Boolean(map && active) &&
    active.x >= map.x - 1 &&
    active.y >= map.y - 1 &&
    active.x + active.width <= map.x + map.width + 1 &&
    active.y + active.height <= map.y + map.height + 1;
  record(
    `desktop step ${step}: current module inside map viewport`,
    activeInView,
    active ? `node at ${Math.round(active.x)},${Math.round(active.y)} ${Math.round(active.width)}x${Math.round(active.height)}` : "active node missing",
  );

  record(
    `desktop step ${step}: current module width >= 150px`,
    Boolean(active && active.width >= 150),
    active ? `${Math.round(active.width)}px` : "missing",
  );

  const label = await page
    .locator("[data-tour-map] .react-flow__node[data-id] [data-active='true'] > div:first-child")
    .first()
    .evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize) * (el.getBoundingClientRect().width / (el.scrollWidth || 1)))
    .catch(() => 0);
  record(
    `desktop step ${step}: module label >= 13px on screen`,
    label >= 13,
    `${label.toFixed(1)}px`,
  );

  record(`desktop step ${step}: no page errors`, errors.length === 0, errors.slice(0, 2).join(" | "));
  await page.close();
}

async function checkPhone(browser, step) {
  const page = await browser.newPage({ viewport: PHONE });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${BASE}/tour/expressjs/express?step=${step}`, { waitUntil: "domcontentloaded" });
  await waitForTour(page);

  const map = await page.locator("[data-tour-map]").boundingBox();
  const active = await page
    .locator("[data-tour-map] .react-flow__node[data-id] [data-active='true']")
    .first()
    .boundingBox();
  const mapFits = Boolean(map && active) && active.x >= map.x - 1 && active.x + active.width <= map.x + map.width + 1;
  record(
    `phone step ${step}: map is 30svh and shows current module`,
    Boolean(map) && Math.abs(map.height - 844 * 0.3) < 12 && mapFits,
    map ? `h=${Math.round(map.height)} node=${active ? Math.round(active.width) + "px" : "missing"}` : "map missing",
  );

  const noHScroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  record(`phone step ${step}: no horizontal scroll`, noHScroll);

  const makeVideo = page.locator('button[aria-label="Make video"]').first();
  const videoBox = await makeVideo.boundingBox().catch(() => null);
  const videoVisible =
    (await makeVideo.isVisible().catch(() => false)) &&
    Boolean(videoBox) &&
    videoBox.x >= 0 &&
    videoBox.x + videoBox.width <= 390 + 1 &&
    videoBox.y >= 0;
  record(
    `phone step ${step}: Make video button is visible in the top bar`,
    videoVisible,
    videoBox ? `${Math.round(videoBox.width)}x${Math.round(videoBox.height)} at x=${Math.round(videoBox.x)}` : "missing",
  );

  const layout = await page.evaluate(() => {
    const main = document.querySelector("main");
    const map = document.querySelector("[data-tour-map]")?.getBoundingClientRect();
    const card = document.querySelector("[data-narration]")?.closest("section")?.getBoundingClientRect();
    const panel = document.querySelector("[data-tour-code-panel]")?.getBoundingClientRect();
    const ask = document.querySelector("[data-ask-box]")?.getBoundingClientRect();
    const transport = document.querySelector("div.fixed.inset-x-0.bottom-0");
    if (!main || !map || !card || !panel || !ask || !transport) return null;
    const scrollTop = main.getBoundingClientRect().top;
    const t = transport.getBoundingClientRect();
    return {
      order: map.top < card.top && card.top < panel.top && panel.top < ask.top,
      panelOffset: panel.top - scrollTop,
      transportHeight: t.height,
      transportBg: getComputedStyle(transport).backgroundColor,
      transportAlpha: getComputedStyle(transport).backgroundColor.startsWith("rgba")
        ? Number.parseFloat(getComputedStyle(transport).backgroundColor.split(",")[3] ?? "0")
        : 1,
      transportPadBottom: getComputedStyle(transport).paddingBottom,
    };
  });
  record(
    `phone step ${step}: column order is map, step card, code, ask`,
    Boolean(layout?.order),
    layout ? `code top ${Math.round(layout.panelOffset)}px` : "layout missing",
  );
  record(
    `phone step ${step}: code panel top is under 1.6 viewport heights`,
    Boolean(layout) && layout.panelOffset < 844 * 1.6,
    layout ? `${Math.round(layout.panelOffset)}px < ${Math.round(844 * 1.6)}px` : "missing",
  );
  record(
    `phone step ${step}: transport is at most 112px tall with a solid background`,
    Boolean(layout) && layout.transportHeight <= 112 && layout.transportAlpha === 1,
    layout ? `${Math.round(layout.transportHeight)}px alpha ${layout.transportAlpha}` : "missing",
  );
  record(
    `phone step ${step}: transport pads the safe area at the bottom`,
    Boolean(layout) && layout.transportPadBottom !== "0px",
    layout ? `padding ${layout.transportPadBottom}` : "missing",
  );

  const center = await page.evaluate(() => {
    const map = document.querySelector("[data-tour-map]")?.getBoundingClientRect();
    const node = document
      .querySelector("[data-tour-map] .react-flow__node[data-id] [data-active='true']")
      ?.getBoundingClientRect();
    if (!map || !node) return null;
    return {
      x: (node.x + node.width / 2 - map.x) / map.width,
      y: (node.y + node.height / 2 - map.y) / map.height,
    };
  });
  const centered =
    Boolean(center) &&
    center.x >= 0.2 &&
    center.x <= 0.8 &&
    center.y >= 0.2 &&
    center.y <= 0.8;
  record(
    `phone step ${step}: current node centered in the middle 60%`,
    centered,
    center ? `x=${center.x.toFixed(2)} y=${center.y.toFixed(2)}` : "missing",
  );

  const counter = page.locator("[data-tour-step-count]").first();
  const counterText = (await counter.evaluate((el) => el.innerText.trim()).catch(() => "")) || "";
  const stepText = Boolean(counterText) && /^(\d+\s*\/\s*\d+|Step \d+ \/ \d+)$/.test(counterText);
  record(
    `phone step ${step}: transport shows the step counter`,
    stepText,
    counterText || "missing",
  );

  const counterClear = await page.evaluate(() => {
    const counter = document.querySelector("[data-tour-step-count]");
    const dots = document.querySelector("[data-tour-dots]");
    const last = dots?.querySelector("button:last-of-type") ?? dots?.lastElementChild;
    if (!counter || !dots || !last) return null;
    const c = counter.getBoundingClientRect();
    const d = last.getBoundingClientRect();
    const dotsBox = dots.getBoundingClientRect();
    const overlap = c.left < d.right - 0.5 && c.right > d.left + 0.5 && c.top < d.bottom && c.bottom > d.top;
    return { overlap, counterLeft: c.left, lastDotRight: d.right, dotsRight: dotsBox.right, dotsClipped: getComputedStyle(dots).overflowX };
  });
  record(
    `phone step ${step}: step counter does not overlap the last dot`,
    Boolean(counterClear) && !counterClear.overlap && counterClear.lastDotRight <= counterClear.counterLeft + 0.5,
    counterClear
      ? `counter ${Math.round(counterClear.counterLeft)} last dot ${Math.round(counterClear.lastDotRight)} overflow ${counterClear.dotsClipped}`
      : "missing",
  );

  const card = page.locator("[data-tour-code-panel]");
  await card.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const panel = await card.boundingBox();
  const visible = await card.isVisible();
  const inViewport = Boolean(panel) && panel.y < 844 && panel.y + panel.height > 0;
  record(
    `phone step ${step}: code panel visible after scrolling`,
    visible && inViewport,
    panel ? `y=${Math.round(panel.y)} h=${Math.round(panel.height)}` : "missing",
  );

  const cardBox = await page.locator("[data-tour-code-panel]").boundingBox();
  await page.evaluate(() => {
    const scroller = document.querySelector("main");
    if (scroller) scroller.scrollTo({ top: scroller.scrollHeight, behavior: "instant" });
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
  });
  await page.waitForTimeout(300);
  const clear = await page.evaluate(() => {
    const transport = document.querySelector("div.fixed.inset-x-0.bottom-0");
    const panel = document.querySelector("[data-tour-code-panel]");
    if (!transport || !panel) return false;
    const t = transport.getBoundingClientRect();
    const p = panel.getBoundingClientRect();
    return p.bottom <= t.top + 2;
  });
  record(
    `phone step ${step}: transport bar does not cover content`,
    clear,
    cardBox ? "panel bottom cleared at page end" : "missing",
  );

  const askClear = await page.evaluate(() => {
    const transport = document.querySelector("div.fixed.inset-x-0.bottom-0");
    const ask = document.querySelector("[data-ask-box]");
    if (!transport || !ask) return null;
    const t = transport.getBoundingClientRect();
    const a = ask.getBoundingClientRect();
    return { askBottom: a.bottom, transportTop: t.top };
  });
  record(
    `phone step ${step}: Ask box sits above the transport at page end`,
    Boolean(askClear) && askClear.askBottom <= askClear.transportTop + 2,
    askClear ? `ask ${Math.round(askClear.askBottom)} <= transport ${Math.round(askClear.transportTop)}` : "missing",
  );

  record(`phone step ${step}: no page errors`, errors.length === 0, errors.slice(0, 2).join(" | "));
  await page.close();
}

async function checkNarration(browser) {
  const page = await browser.newPage({ viewport: DESKTOP });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${BASE}/tour/psf/requests?step=3&depth=expert`, { waitUntil: "domcontentloaded" });
  await waitForTour(page);

  const narration = page.locator("[data-narration]").first();
  const present = await narration.count();
  const read = await narration.evaluate((el) => ({
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
    overflowY: getComputedStyle(el).overflowY,
    tail: el.querySelector("p")?.textContent?.trim().slice(-40) ?? "",
  })).catch(() => null);

  const scrollable = Boolean(read && /auto|scroll/.test(read.overflowY));
  const reachable = Boolean(read && (read.scrollHeight <= read.clientHeight + 2 || scrollable));
  record(
    "narration: step card keeps the whole text reachable",
    present > 0 && reachable,
    read ? `${read.scrollHeight}/${read.clientHeight}px ${read.overflowY}` : "narration missing",
  );

  let tailVisible = false;
  if (present > 0) {
    await narration.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await page.waitForTimeout(300);
    tailVisible = await narration.evaluate((el) => {
      const para = el.querySelector("p");
      if (!para) return false;
      const box = el.getBoundingClientRect();
      const last = para.getBoundingClientRect();
      return last.bottom <= box.bottom + 1 && last.bottom > box.top;
    });
  }
  record(
    "narration: the last sentence can be scrolled into view",
    tailVisible,
    read ? `ends "${read.tail}"` : "narration missing",
  );

  record("narration: no page errors", errors.length === 0, errors.slice(0, 2).join(" | "));
  await page.close();
}

async function checkCamera(browser) {
  const page = await browser.newPage({ viewport: DESKTOP });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${BASE}/tour/expressjs/express?step=1&voice=0&autoplay=1`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-tour-map] .react-flow__node", { timeout: 45000 });
  await page.waitForTimeout(3000);

  const scale = await page
    .locator("[data-tour-map] .react-flow__viewport")
    .first()
    .evaluate((el) => {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform);
      return matrix.a;
    })
    .catch(() => 0);
  record(
    "camera: playback zooms onto the current step",
    scale > 0.6,
    `scale ${scale.toFixed(3)}`,
  );

  record("camera: no page errors", errors.length === 0, errors.slice(0, 2).join(" | "));
  await page.close();
}

async function checkAsk(browser, step) {
  const page = await browser.newPage({ viewport: DESKTOP });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${BASE}/tour/expressjs/express?step=${step}`, { waitUntil: "domcontentloaded" });
  await waitForTour(page);

  const started = Date.now();
  await page.locator("[data-ask-box] button", { hasText: "Ask about this" }).first().click();
  await page.locator("[data-ask-box] input").fill("Where is this used?");
  await page.locator("[data-ask-send]").click();

  let chip = null;
  let waitError = "";
  try {
    await page.locator("[data-ask-ref]").first().waitFor({ state: "visible", timeout: 60000 });
    chip = page.locator("[data-ask-ref]").first();
  } catch (error) {
    chip = null;
    waitError = error instanceof Error ? error.message.split("\n")[0] : String(error);
  }
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  const chipText = chip ? await chip.textContent() : null;
  record(
    `ask step ${step}: answer arrives with a ref chip within 60 s`,
    Boolean(chipText && /\S+:\d+-\d+/.test(chipText)),
    chipText ? `${chipText.trim()} in ${elapsed}s` : `no ref chip in ${elapsed}s ${waitError}`,
  );

  const answered = await page.locator("[data-ask-box] p.text-sm").first().textContent().catch(() => null);
  record(
    `ask step ${step}: answer text is 2+ sentences`,
    Boolean(answered && answered.trim().length > 40),
    answered ? `${answered.trim().slice(0, 48)}…` : "missing",
  );

  if (chip) {
    await chip.click();
    await page.waitForTimeout(900);
    const applied = await page.evaluate(() => {
      const header = document.querySelector("[data-tour-code-panel] header")?.textContent ?? "";
      const active = document.querySelector("[data-tour-map] .react-flow__node[data-id] [data-active='true']");
      return { header: header.trim(), glow: active?.getAttribute("data-module") ?? null };
    });
    const chipPath = (chipText ?? "").split(":")[0]?.trim() ?? "";
    record(
      `ask step ${step}: ref chip drives the code panel and map glow`,
      Boolean(chipPath) && applied.header.includes(chipPath) && Boolean(applied.glow),
      `panel "${applied.header}" glow "${applied.glow}"`,
    );
  }

  record(`ask step ${step}: no page errors`, errors.length === 0, errors.slice(0, 2).join(" | "));
  await page.close();
}

const browser = await chromium.launch();
try {
  await checkDesktop(browser, 1);
  await checkDesktop(browser, 3);
  await checkPhone(browser, 1);
  await checkPhone(browser, 3);
  await checkNarration(browser);
  await checkCamera(browser);
  await checkAsk(browser, 3);
} finally {
  await browser.close();
}

const failed = results.filter((entry) => !entry.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length > 0) {
  console.log(`FAILED: ${failed.map((entry) => entry.name).join("; ")}`);
  process.exitCode = 1;
}
