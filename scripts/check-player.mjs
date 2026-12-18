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

  if (step === 1) {
    const title = await page.evaluate(() => {
      const h2 = document.querySelector("[data-narration]")?.closest("section")?.querySelector("h2");
      if (!h2) return null;
      const cs = getComputedStyle(h2);
      const lineHeight = cs.lineHeight === "normal" ? Number.parseFloat(cs.fontSize) * 1.2 : Number.parseFloat(cs.lineHeight);
      const height = h2.getBoundingClientRect().height;
      return { height, lineHeight, ratio: lineHeight > 0 ? height / lineHeight : 0, text: h2.textContent?.trim() ?? "" };
    });
    record(
      `desktop step ${step}: step title is one line`,
      Boolean(title) && title.ratio < 1.6,
      title ? `${Math.round(title.height)}px / ${Math.round(title.lineHeight)}px "${title.text}"` : "title missing",
    );
  }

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
    `phone step ${step}: map is a 160px strip and shows current module`,
    Boolean(map) && Math.abs(map.height - 160) < 12 && mapFits,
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
      order: map.top < card.top && card.top < ask.top && ask.top < panel.top,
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
    `phone step ${step}: column order is map, step card, Ask row, code`,
    Boolean(layout?.order),
    layout ? `code top ${Math.round(layout.panelOffset)}px` : "layout missing",
  );
  record(
    `phone step ${step}: code panel top is under 1.6 viewport heights`,
    Boolean(layout) && layout.panelOffset < 844 * 1.6,
    layout ? `${Math.round(layout.panelOffset)}px < ${Math.round(844 * 1.6)}px` : "missing",
  );
  const phoneClear = await page.evaluate(() => {
    const inter = (a, b) => Boolean(a && b) && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const btn = document.querySelector('button[aria-label="Expand map"]')?.getBoundingClientRect();
    const nodes = [...document.querySelectorAll("[data-tour-map] .react-flow__node")].map((node) => node.getBoundingClientRect());
    const ask = document.querySelector("[data-ask-box]")?.getBoundingClientRect();
    const code = document.querySelector("[data-tour-code]")?.getBoundingClientRect();
    return {
      buttonOverNode: Boolean(btn) && nodes.some((node) => inter(btn, node)),
      askOverCode: inter(ask, code),
    };
  });
  record(
    `phone step ${step}: Expand map button does not intersect any node`,
    Boolean(phoneClear) && !phoneClear.buttonOverNode,
    phoneClear ? (phoneClear.buttonOverNode ? "overlap" : "clear") : "missing",
  );
  record(
    `phone step ${step}: Ask row does not intersect the code panel`,
    Boolean(phoneClear) && !phoneClear.askOverCode,
    phoneClear ? (phoneClear.askOverCode ? "overlap" : "clear") : "missing",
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

async function checkVoiceDefault(browser) {
  const page = await browser.newPage({ viewport: DESKTOP });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.__speakCalls = 0;
    if (window.speechSynthesis) {
      window.speechSynthesis.speak = () => {
        window.__speakCalls += 1;
      };
      window.speechSynthesis.cancel = () => {};
      window.speechSynthesis.getVoices = () => [];
    }
  });
  await page.goto(`${BASE}/tour/expressjs/express?autoplay=1`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-tour-map] .react-flow__node", { timeout: 45000 });
  await page.waitForTimeout(2500);
  const speakCalls = await page.evaluate(() => window.__speakCalls ?? 0);
  record("voice default: autoplay never calls speechSynthesis.speak", speakCalls === 0, `${speakCalls} calls`);
  const button = page.locator('button[aria-label^="Voice"]').first();
  const label = (await button.getAttribute("aria-label").catch(() => null)) ?? "";
  record("voice default: the Voice button reads Voice off", label === "Voice off", label || "missing");
  record("voice default: no page errors", errors.length === 0, errors.slice(0, 2).join(" | "));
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

async function checkMapFits(browser, step) {
  const page = await browser.newPage({ viewport: DESKTOP });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${BASE}/tour/expressjs/express?step=${step}`, { waitUntil: "domcontentloaded" });
  await waitForTour(page);

  const fit = await page.evaluate(() => {
    const map = document.querySelector("[data-tour-map]")?.getBoundingClientRect();
    if (!map) return null;
    const nodes = [...document.querySelectorAll("[data-tour-map] .react-flow__node")].map((node) => {
      const box = node.getBoundingClientRect();
      return {
        id: node.getAttribute("data-id") ?? "",
        outside:
          box.left < map.left - 1 ||
          box.top < map.top - 1 ||
          box.right > map.right + 1 ||
          box.bottom > map.bottom + 1,
      };
    });
    const attribution = document.querySelector(".react-flow__attribution")?.getBoundingClientRect() ?? null;
    const overlap = attribution
      ? [...document.querySelectorAll("[data-tour-map] .react-flow__node")].some((node) => {
          const box = node.getBoundingClientRect();
          return (
            attribution.left < box.right &&
            attribution.right > box.left &&
            attribution.top < box.bottom &&
            attribution.bottom > box.top
          );
        })
      : false;
    return { total: nodes.length, outside: nodes.filter((node) => node.outside).map((node) => node.id), overlap };
  });

  record(
    `map step ${step}: every module is inside the map frame`,
    Boolean(fit) && fit.total > 0 && fit.outside.length === 0,
    fit ? `${fit.total - fit.outside.length}/${fit.total} inside${fit.outside.length ? ` (out: ${fit.outside.join(", ")})` : ""}` : "map missing",
  );
  record(
    `map step ${step}: attribution does not cover a module`,
    Boolean(fit) && !fit.overlap,
    fit ? (fit.overlap ? "overlap" : "clear") : "map missing",
  );

  record(`map step ${step}: no page errors`, errors.length === 0, errors.slice(0, 2).join(" | "));
  await page.close();
}

async function popoverInside(page) {
  return page.evaluate(() => {
    const popover = document.querySelector("[data-module-popover]");
    if (!popover) return null;
    const box = popover.getBoundingClientRect();
    const inter = (a, b) => Boolean(a && b) && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const card = document.querySelector("[data-narration]")?.closest("section")?.getBoundingClientRect();
    const code = document.querySelector("[data-tour-code]")?.getBoundingClientRect();
    return {
      visible: box.width > 0 && box.height > 0 && getComputedStyle(popover).visibility !== "hidden",
      inside:
        box.left >= 0 && box.top >= 0 && box.right <= window.innerWidth + 1 && box.bottom <= window.innerHeight + 1,
      overlaps: inter(box, card) || inter(box, code),
      box: `${Math.round(box.left)},${Math.round(box.top)} ${Math.round(box.width)}x${Math.round(box.height)}`,
    };
  });
}

async function checkPopover(browser, viewport, label) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${BASE}/tour/expressjs/express?step=6`, { waitUntil: "domcontentloaded" });
  await waitForTour(page);

  await page.locator("[data-tour-map] .react-flow__node[data-id] [data-active='true']").first().click();
  const result = await page
    .locator("[data-module-popover]")
    .first()
    .waitFor({ state: "visible", timeout: 5000 })
    .then(() => popoverInside(page))
    .catch(() => null);

  record(
    `${label}: module popover is visible and inside the viewport`,
    Boolean(result?.visible && result?.inside),
    result ? result.box : "popover missing",
  );
  if (viewport.width >= 1024) {
    record(
      `${label}: module popover does not overlap the step card or code panel`,
      Boolean(result) && !result.overlaps,
      result ? (result.overlaps ? "overlap" : "clear") : "popover missing",
    );
  }

  record(`${label}: no page errors`, errors.length === 0, errors.slice(0, 2).join(" | "));
  await page.close();
}

async function checkOverlayEscape(browser, viewport, label) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${BASE}/tour/expressjs/express?step=1`, { waitUntil: "domcontentloaded" });
  await waitForTour(page);

  for (const [buttonLabel, dialogName] of [
    ["Make video", "Make video"],
    ["Nexus", "Nexus run"],
  ]) {
    const opener = page.locator(`button[aria-label="${buttonLabel}"]`).first();
    await opener.click();
    const dialog = page.locator(`[role="dialog"][aria-label="${dialogName}"]`);
    const opened = await dialog
      .waitFor({ state: "visible", timeout: 5000 })
      .then(() => true)
      .catch(() => false);
    const focusedInDialog = await page.evaluate((name) => {
      const active = document.activeElement;
      return Boolean(active && active.closest(`[role="dialog"][aria-label="${name}"]`));
    }, dialogName);
    await page.keyboard.press("Escape");
    const closed = await dialog
      .waitFor({ state: "hidden", timeout: 5000 })
      .then(() => true)
      .catch(() => false);
    await page.waitForTimeout(100);
    const focusedLabel = await page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? null);
    record(
      `${label}: Escape closes ${dialogName} and returns focus to ${buttonLabel}`,
      opened && focusedInDialog && closed && focusedLabel === buttonLabel,
      `opened=${opened} focusIn=${focusedInDialog} closed=${closed} focus="${focusedLabel}"`,
    );
  }

  record(`${label}: overlay Escape no page errors`, errors.length === 0, errors.slice(0, 2).join(" | "));
  await page.close();
}

async function checkNarrationMarkup(browser) {
  const page = await browser.newPage({ viewport: DESKTOP });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${BASE}/tour/expressjs/express?step=6&depth=expert`, { waitUntil: "domcontentloaded" });
  await waitForTour(page);

  const markup = await page.evaluate(() => {
    const narration = document.querySelector("[data-narration]");
    if (!narration) return null;
    return { text: narration.textContent ?? "", codes: narration.querySelectorAll("code").length };
  });
  record(
    "narration expert: no raw backticks and inline code is rendered",
    Boolean(markup) && !markup.text.includes("`") && markup.codes > 0,
    markup ? `${markup.codes} code elements, backticks ${(markup.text.match(/`/g) ?? []).length}` : "narration missing",
  );

  await page.locator("[data-ask-box] button", { hasText: "Ask about this" }).first().click();
  await page.waitForTimeout(400);
  const codeHeight = await page
    .locator("[data-tour-code]")
    .first()
    .evaluate((el) => el.getBoundingClientRect().height)
    .catch(() => 0);
  record(
    "ask open: the code panel keeps at least 280px",
    codeHeight >= 280,
    `${Math.round(codeHeight)}px`,
  );

  record("narration expert: no page errors", errors.length === 0, errors.slice(0, 2).join(" | "));
  await page.close();
}

async function checkPhoneTargets(browser) {
  const page = await browser.newPage({ viewport: PHONE });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${BASE}/tour/expressjs/express?step=3`, { waitUntil: "domcontentloaded" });
  await waitForTour(page);

  const targets = await page.evaluate(() => {
    const player = document.querySelector("main")?.parentElement;
    if (!player) return null;
    const buttons = [...player.querySelectorAll("button")].filter((button) => {
      const style = getComputedStyle(button);
      const box = button.getBoundingClientRect();
      return style.visibility !== "hidden" && style.display !== "none" && box.width > 0 && box.height > 0;
    });
    const small = [];
    const named = {};
    for (const button of buttons) {
      const box = button.getBoundingClientRect();
      const label = button.getAttribute("aria-label") ?? button.textContent?.trim() ?? "";
      const stepButton = /^Go to step \d+$/.test(label);
      if (!stepButton && (box.width < 24 || box.height < 24)) {
        small.push(`${label || "?"} ${Math.round(box.width)}x${Math.round(box.height)}`);
      }
      if (label) named[label] = { w: Math.round(box.width), h: Math.round(box.height) };
    }
    return { count: buttons.length, small, named };
  });
  record(
    "phone targets: every visible button is at least 24x24",
    Boolean(targets) && targets.small.length === 0,
    targets ? `${targets.count} buttons${targets.small.length ? `, small: ${targets.small.join(", ")}` : ""}` : "player missing",
  );

  const primary = [
    ["Play", "Pause"],
    ["Next"],
    ["Ask about this step"],
    ["More"],
    ["Beginner"],
    ["Developer"],
    ["Expert"],
    ["Nexus"],
    ["Copy link"],
    ["Make video"],
    ["Expand map"],
    ["Previous", "Back"],
  ];
  const shortPrimary = primary.filter((group) => {
    const size = group.map((label) => targets?.named[label]).find(Boolean);
    return !size || size.h < 44;
  });
  record(
    "phone targets: primary controls are at least 44px tall",
    Boolean(targets) && shortPrimary.length === 0,
    shortPrimary.length ? `short: ${shortPrimary.map((group) => group.join("/")).join(", ")}` : "all primary controls >= 44px",
  );

  const track = await page.evaluate(() => {
    const steps = [...document.querySelectorAll("[data-tour-dots] button")];
    return steps.map((button) => {
      const box = button.getBoundingClientRect();
      return { name: button.getAttribute("aria-label"), h: Math.round(box.height), w: Math.round(box.width) };
    });
  });
  const namedSteps = track.every((entry, index) => entry.name === `Go to step ${index + 1}`);
  const shortSteps = track.filter((entry) => entry.h < 24);
  record(
    "phone targets: step track keeps one 24px button per step named Go to step N",
    track.length > 0 && namedSteps && shortSteps.length === 0,
    `${track.length} steps, min height ${Math.min(...track.map((entry) => entry.h))}px`,
  );

  const ticks = await page.locator("[data-tour-dots] [data-step-tick]").count();
  record(
    "step track: one tick element per step",
    track.length > 0 && ticks === track.length,
    `${ticks} ticks for ${track.length} steps`,
  );

  const codeTop = await page.evaluate(() => {
    const scroller = document.querySelector("main");
    const code = document.querySelector("[data-tour-code]");
    if (!scroller || !code) return null;
    return code.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  });
  record(
    "phone layout: code panel starts under 1.0 viewport height",
    codeTop !== null && codeTop < 844,
    codeTop === null ? "missing" : `${Math.round(codeTop)}px < 844px`,
  );

  const dock = await page.evaluate(() => {
    const dock = document.querySelector("div.fixed.inset-x-0.bottom-0");
    if (!dock) return null;
    const inset = Number.parseFloat(getComputedStyle(dock).paddingBottom) || 0;
    const box = dock.getBoundingClientRect();
    const rows = [...dock.querySelectorAll(":scope > div")].length;
    return { height: box.height, inset, rows };
  });
  record(
    "phone dock: at most 72px plus the safe-area inset",
    Boolean(dock) && dock.height <= 72 + (dock?.inset ?? 0) + 1,
    dock ? `${Math.round(dock.height)}px (inset ${Math.round(dock.inset)}px)` : "dock missing",
  );

  const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  record("phone layout: no horizontal page overflow", noOverflow);

  await page.getByRole("button", { name: "Expand map", exact: true }).click();
  await page.waitForTimeout(700);
  const overlay = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"][aria-label="Architecture map"]');
    if (!dialog) return null;
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    const nodes = [...dialog.querySelectorAll(".react-flow__node")].map((node) => {
      const box = node.getBoundingClientRect();
      return box.left >= -1 && box.top >= -1 && box.right <= viewport.width + 1 && box.bottom <= viewport.height + 1;
    });
    return { total: nodes.length, inside: nodes.filter(Boolean).length };
  });
  record(
    "phone map overlay: Expand map fits every module inside the viewport",
    Boolean(overlay) && overlay.total > 0 && overlay.inside === overlay.total,
    overlay ? `${overlay.inside}/${overlay.total} nodes inside` : "overlay missing",
  );

  await page.getByRole("button", { name: "Close map", exact: true }).click();
  await page.waitForTimeout(400);
  const closed = await page.evaluate(() => !document.querySelector('[role="dialog"][aria-label="Architecture map"]'));
  record("phone map overlay: Close map closes the overlay", closed);

  record("phone targets: no page errors", errors.length === 0, errors.slice(0, 2).join(" | "));
  await page.close();
}

async function checkMapEdges(browser) {
  const page = await browser.newPage({ viewport: DESKTOP });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${BASE}/tour/expressjs/express?step=6`, { waitUntil: "domcontentloaded" });
  await waitForTour(page);

  const reading = await page.evaluate(() => {
    const map = document.querySelector("[data-tour-map]");
    if (!map) return null;
    const nodes = [...map.querySelectorAll(".react-flow__node")].map((node) => node.getBoundingClientRect());
    const edges = [...map.querySelectorAll(".react-flow__edge path")].map((path) => path.getBoundingClientRect());
    const visible = edges.filter((box) => box.width > 1 && box.height > 1);
    const uncovered = visible.filter((edge) => {
      const mid = { x: edge.left + edge.width / 2, y: edge.top + edge.height / 2 };
      return !nodes.some((node) => mid.x >= node.left && mid.x <= node.right && mid.y >= node.top && mid.y <= node.bottom);
    });
    const viewport = map.querySelector(".react-flow__viewport");
    const zoom = viewport ? new DOMMatrixReadOnly(getComputedStyle(viewport).transform).a : 0;
    return { edges: visible.length, uncovered: uncovered.length, zoom };
  });
  record(
    "map edges: an import edge runs in the gap between modules",
    Boolean(reading) && reading.uncovered > 0,
    reading ? `${reading.uncovered}/${reading.edges} edges in a gap` : "map missing",
  );
  record(
    "map edges: the viewport zoom is at least 0.55",
    Boolean(reading) && reading.zoom >= 0.55,
    reading ? `zoom ${reading.zoom.toFixed(3)}` : "map missing",
  );

  record("map edges: no page errors", errors.length === 0, errors.slice(0, 2).join(" | "));
  await page.close();
}

async function checkSimpleLink(browser, viewport, label) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${BASE}/tour/expressjs/express`, { waitUntil: "domcontentloaded" });
  await waitForTour(page);

  const link = page.locator('a[aria-label="Open the virtual repo"]').first();
  const href = await link.getAttribute("href").catch(() => null);
  record(
    `${label}: virtual repo link points to /simple/<owner>/<repo>`,
    href === "/simple/expressjs/express",
    href ?? "missing",
  );

  const box = await link.boundingBox().catch(() => null);
  const visible =
    (await link.isVisible().catch(() => false)) &&
    Boolean(box) &&
    box.x >= 0 &&
    box.x + box.width <= viewport.width + 1 &&
    box.y >= 0;
  record(
    `${label}: virtual repo link is visible in the top bar`,
    visible,
    box ? `${Math.round(box.width)}x${Math.round(box.height)} at x=${Math.round(box.x)}` : "missing",
  );

  const bar = await page.evaluate(() => {
    const header = document.querySelector("header");
    if (!header) return null;
    const box = header.getBoundingClientRect();
    return { scrollWidth: header.scrollWidth, clientWidth: header.clientWidth, right: box.right, left: box.left };
  });
  record(
    `${label}: top bar does not overflow at ${viewport.width}px`,
    Boolean(bar) && bar.scrollWidth <= bar.clientWidth + 1 && bar.right <= viewport.width + 1 && bar.left >= -1,
    bar ? `scroll ${bar.scrollWidth} of ${bar.clientWidth}` : "missing",
  );

  record(`${label}: no page errors`, errors.length === 0, errors.slice(0, 2).join(" | "));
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
  await checkVoiceDefault(browser);
  await checkAsk(browser, 3);
  await checkMapFits(browser, 1);
  await checkMapFits(browser, 6);
  await checkMapFits(browser, 13);
  await checkPopover(browser, DESKTOP, "popover desktop");
  await checkPopover(browser, PHONE, "popover phone");
  await checkOverlayEscape(browser, DESKTOP, "overlay desktop");
  await checkOverlayEscape(browser, PHONE, "overlay phone");
  await checkNarrationMarkup(browser);
  await checkPhoneTargets(browser);
  await checkMapEdges(browser);
  await checkSimpleLink(browser, DESKTOP, "virtual repo desktop");
  await checkSimpleLink(browser, PHONE, "virtual repo phone");
} finally {
  await browser.close();
}

const failed = results.filter((entry) => !entry.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length > 0) {
  console.log(`FAILED: ${failed.map((entry) => entry.name).join("; ")}`);
  process.exitCode = 1;
}
