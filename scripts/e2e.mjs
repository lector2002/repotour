import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const BASE_URL = (process.env.BASE_URL ?? "http://localhost:4000").replace(/\/+$/, "");
const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const TIMEOUTS = {
  nav: 30_000,
  analysis: Number(process.env.REPOTOUR_ANALYSIS_TIMEOUT_MS ?? 900_000),
  ask: 120_000,
  video: 300_000,
};

function describe(error) {
  const message = error instanceof Error ? error.message : String(error);
  return message.split("\n").slice(0, 2).join(" ").slice(0, 300);
}

function parseRepo(input) {
  const cleaned = input
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "");
  const parts = cleaned.split("/").filter(Boolean);
  if (parts[0]?.toLowerCase() === "github.com") parts.shift();
  const [owner, rawRepo] = parts;
  if (!owner || !rawRepo) throw new Error(`Use owner/repo or local/self, got "${input}"`);
  return { owner, repo: rawRepo.replace(/\.git$/i, "") };
}

function makeRecorder(dir, result) {
  return async function step(index, name, run, page) {
    const file = `${String(index).padStart(2, "0")}-${name}.png`;
    const started = Date.now();
    try {
      const detail = await run(file);
      result.steps.push({ step: index, name, file, pass: true, ms: Date.now() - started, detail: detail ?? "" });
    } catch (error) {
      result.steps.push({ step: index, name, file, pass: false, ms: Date.now() - started, detail: describe(error) });
      if (page) await page.screenshot({ path: join(dir, file) }).catch(() => undefined);
    }
  };
}

async function readModelCounts(page) {
  return page.$$eval("[data-model]", (nodes) =>
    nodes.map((node) => ({ model: node.dataset.model ?? "", calls: Number(node.dataset.calls ?? 0) })),
  );
}

async function waitForPlayer(page) {
  await page.locator("[data-tour-map] .react-flow__node[data-id]").first().waitFor({
    state: "visible",
    timeout: TIMEOUTS.analysis,
  });
  await page.waitForTimeout(1500);
}

async function stepLabel(page) {
  return (await page.locator("text=/Step \\d+ \\/ \\d+/").first().textContent({ timeout: 5000 }))?.trim() ?? "";
}

async function downloadVideo(page, dir) {
  await page.waitForTimeout(1200);
  const captured = await page.evaluate(async () => {
    const link = document.querySelector("[data-video-download]");
    const video = document.querySelector('[role="dialog"][aria-label="Make video"] video');
    if (!link) return null;
    if (video && video.readyState < 1) {
      await new Promise((done) => {
        video.addEventListener("loadedmetadata", done, { once: true });
        setTimeout(done, 3000);
      });
    }
    const blob = await (await fetch(link.href)).blob();
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    for (let index = 0; index < bytes.length; index += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
    }
    return {
      base64: btoa(binary),
      mime: blob.type,
      size: blob.size,
      duration: video && Number.isFinite(video.duration) ? video.duration : null,
    };
  });
  if (!captured) throw new Error("The video download link is missing.");
  const extension = captured.mime.startsWith("video/mp4") ? "mp4" : "webm";
  const name = `tour.${extension === "webm" ? "webm" : extension}`;
  await writeFile(join(dir, name), Buffer.from(captured.base64, "base64"));
  return {
    file: name,
    mime: captured.mime,
    size: captured.size,
    durationMs: captured.duration === null ? null : Math.round(captured.duration * 1000),
  };
}

async function runRepo(browser, input) {
  const { owner, repo } = parseRepo(input);
  const dir = join(ROOT, "output", "proof", `${owner}__${repo}`);
  await mkdir(dir, { recursive: true });
  const startedAt = Date.now();
  const result = {
    repo: `${owner}/${repo}`,
    baseUrl: BASE_URL,
    startedAt: new Date().toISOString(),
    steps: [],
    modelCounts: [],
    video: null,
  };
  const step = makeRecorder(dir, result);
  const tourUrl = `${BASE_URL}/tour/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const page = await browser.newPage({ viewport: DESKTOP });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const shot = (file) => page.screenshot({ path: join(dir, file) });

  await step(
    1,
    "landing-url-typed",
    async (file) => {
      await page.goto(BASE_URL, { waitUntil: "domcontentloaded", timeout: TIMEOUTS.nav });
      await page.waitForFunction(
        () => {
          const heading = document.querySelector("h1");
          return Boolean(heading) && getComputedStyle(heading).opacity === "1";
        },
        null,
        { timeout: 10_000 },
      );
      await page.waitForTimeout(200);
      await page.getByLabel("GitHub repository").fill(`${owner}/${repo}`);
      await shot(file);
      const value = await page.getByLabel("GitHub repository").inputValue();
      if (value !== `${owner}/${repo}`) throw new Error(`The input shows "${value}".`);
      return `typed ${value}`;
    },
    page,
  );

  await step(
    2,
    "analysis-nexus-streaming",
    async (file) => {
      await page.getByRole("button", { name: "Start tour" }).click();
      const panel = page.locator("[data-nexus-panel]");
      const map = page.locator("[data-tour-map]");
      await Promise.race([
        panel.waitFor({ state: "visible", timeout: TIMEOUTS.nav }),
        map.waitFor({ state: "visible", timeout: TIMEOUTS.nav }),
      ]).catch(() => undefined);
      if (!(await panel.isVisible().catch(() => false))) {
        await page.goto(`${tourUrl}?analyze=1`, { waitUntil: "domcontentloaded", timeout: TIMEOUTS.nav });
        await panel.waitFor({ state: "visible", timeout: TIMEOUTS.nav });
      }
      await page.waitForTimeout(5000);
      const events = await page.locator("[data-nexus-event]").count();
      result.modelCounts = await readModelCounts(page);
      await shot(file);
      if (!(await panel.isVisible().catch(() => false))) {
        throw new Error("The Nexus panel closed before the 5 s screenshot (cached run replayed too fast).");
      }
      if (events === 0) throw new Error("The Nexus panel showed no events after 5 s.");
      return `${events} events visible, models: ${result.modelCounts.map((m) => m.model).join(", ") || "none"}`;
    },
    page,
  );

  await step(
    3,
    "analysis-finished",
    async (file) => {
      const open = page.getByRole("button", { name: "Open the tour", exact: true });
      const map = page.locator("[data-tour-map] .react-flow__node[data-id]").first();
      const deadline = Date.now() + TIMEOUTS.analysis;
      let found = null;
      while (Date.now() < deadline && !found) {
        if (await open.isVisible().catch(() => false)) found = "button";
        else if (await map.isVisible().catch(() => false)) found = "map";
        else await page.waitForTimeout(500);
      }
      if (!found) throw new Error(`Neither the tour button nor the map appeared within ${TIMEOUTS.analysis / 1000} s.`);
      if (found === "button") await open.click();
      await waitForPlayer(page);
      const counts = await readModelCounts(page);
      if (counts.length > 0) result.modelCounts = counts;
      await shot(file);
      const nodes = await page.locator("[data-tour-map] .react-flow__node[data-id]").count();
      return `player ready via ${found} with ${nodes} modules`;
    },
    page,
  );

  await step(
    4,
    "player-step-1",
    async (file) => {
      await page.getByRole("button", { name: "Go to step 1", exact: true }).click();
      await page.waitForTimeout(900);
      await shot(file);
      const label = await stepLabel(page);
      if (!label.startsWith("Step 1 /")) throw new Error(`The transport shows "${label}".`);
      return label;
    },
    page,
  );

  await step(
    5,
    "player-next-twice",
    async (file) => {
      const next = page.getByRole("button", { name: "Next", exact: true });
      await next.click();
      await page.waitForTimeout(700);
      await next.click();
      await page.waitForTimeout(1100);
      await shot(file);
      const label = await stepLabel(page);
      if (!label.startsWith("Step 3 /")) throw new Error(`The transport shows "${label}" after two Next clicks.`);
      return label;
    },
    page,
  );

  await step(
    6,
    "depth-beginner",
    async (file) => {
      const radio = page.getByRole("radio", { name: "Beginner", exact: true });
      await radio.click();
      await page.waitForTimeout(900);
      await shot(file);
      if ((await radio.getAttribute("aria-checked")) !== "true") throw new Error("Beginner is not selected.");
      return "Beginner narration selected";
    },
    page,
  );

  await step(
    7,
    "depth-expert",
    async (file) => {
      const radio = page.getByRole("radio", { name: "Expert", exact: true });
      await radio.click();
      await page.waitForTimeout(900);
      await shot(file);
      if ((await radio.getAttribute("aria-checked")) !== "true") throw new Error("Expert is not selected.");
      return "Expert narration selected";
    },
    page,
  );

  await step(
    8,
    "module-popover",
    async (file) => {
      const node = page.locator("[data-tour-map] .react-flow__node[data-id] [role='button']").first();
      await node.click({ timeout: 10_000 });
      const popover = page.locator("[data-module-popover]").first();
      await popover.waitFor({ state: "visible", timeout: 10_000 });
      await page.waitForTimeout(500);
      await shot(file);
      const text = (await popover.textContent())?.trim() ?? "";
      if (!text) throw new Error("The module popover is empty.");
      await page.locator("[data-tour-map] .react-flow__pane").click({ position: { x: 8, y: 8 } }).catch(() => undefined);
      return `${text.slice(0, 80)}`;
    },
    page,
  );

  await step(
    9,
    "ask-with-refs",
    async (file) => {
      await page.getByRole("button", { name: /Ask about this/ }).click();
      await page.getByLabel("Ask a question about this step").fill("Where does this get called from?");
      await page.getByRole("button", { name: "Send question", exact: true }).click();
      await page.locator("[data-ask-ref]").first().waitFor({ state: "visible", timeout: TIMEOUTS.ask });
      await page.waitForTimeout(600);
      await shot(file);
      const refs = await page.locator("[data-ask-ref]").count();
      const answer = (await page.locator("[data-ask-answer]").first().textContent())?.trim() ?? "";
      if (refs === 0) throw new Error("The answer has no ref chips.");
      if (answer.length < 20) throw new Error("The answer text is too short.");
      return `${refs} refs, answer ${answer.length} chars`;
    },
    page,
  );

  await step(
    10,
    "nexus-drawer",
    async (file) => {
      await page.getByRole("button", { name: "Nexus", exact: true }).click();
      const drawer = page.getByRole("dialog", { name: "Nexus run" });
      await drawer.waitFor({ state: "visible", timeout: 10_000 });
      await page.waitForTimeout(500);
      const counts = await readModelCounts(page);
      if (counts.length > 0) result.modelCounts = counts;
      await shot(file);
      await page.getByRole("button", { name: "Close", exact: true }).click();
      await drawer.waitFor({ state: "hidden", timeout: 10_000 });
      return counts.map((entry) => `${entry.model}: ${entry.calls}`).join(", ") || "no routed calls";
    },
    page,
  );

  await step(
    11,
    "video-rendering",
    async (file) => {
      await page.getByRole("button", { name: "Make video", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "Make video" });
      await dialog.waitFor({ state: "visible", timeout: 10_000 });
      await dialog.getByRole("button", { name: "Render", exact: true }).click();
      const phase = page.locator('[data-video-phase="recording"], [data-video-phase="done"]').first();
      await phase.waitFor({ state: "visible", timeout: 120_000 });
      const reached = await phase.getAttribute("data-video-phase");
      if (reached === "recording") await page.waitForTimeout(3000);
      await shot(file);
      return reached === "recording" ? "recording phase visible" : "cached video, done without a recording phase";
    },
    page,
  );

  await step(
    12,
    "video-done",
    async (file) => {
      await page.locator('[data-video-phase="done"]').waitFor({ state: "visible", timeout: TIMEOUTS.video });
      await shot(file);
      result.video = await downloadVideo(page, dir);
      await page.getByRole("dialog", { name: "Make video" }).getByRole("button", { name: "Close", exact: true }).click();
      return `${result.video.mime} ${(result.video.size / 1e6).toFixed(1)} MB ${
        result.video.durationMs === null ? "duration unknown" : `${Math.round(result.video.durationMs / 1000)} s`
      }`;
    },
    page,
  );

  await page.close().catch(() => undefined);

  await step(13, "phone-player", async (file) => {
    const phone = await browser.newPage({ viewport: PHONE });
    try {
      await phone.goto(`${tourUrl}?step=1`, { waitUntil: "domcontentloaded", timeout: TIMEOUTS.nav });
      await phone.locator("[data-tour-map] .react-flow__node[data-id]").first().waitFor({
        state: "visible",
        timeout: TIMEOUTS.analysis,
      });
      await phone.waitForTimeout(1500);
      await phone.screenshot({ path: join(dir, file) });
      const noHScroll = await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
      const label = await stepLabel(phone);
      if (!noHScroll) throw new Error("The phone layout scrolls horizontally.");
      return `390x844, ${label}`;
    } finally {
      await phone.close().catch(() => undefined);
    }
  });

  result.finishedAt = new Date().toISOString();
  result.elapsedMs = Date.now() - startedAt;
  result.pageErrors = pageErrors.slice(0, 5);
  await writeFile(join(dir, "result.json"), `${JSON.stringify(result, null, 2)}\n`, "utf8");

  const passed = result.steps.filter((entry) => entry.pass).length;
  const failed = result.steps.filter((entry) => !entry.pass);
  const models = result.modelCounts.map((entry) => `${entry.model} (${entry.calls})`).join(", ") || "none";
  const video = result.video
    ? `${result.video.mime} ${(result.video.size / 1e6).toFixed(1)} MB ${Math.round((result.video.durationMs ?? 0) / 1000)} s`
    : "none";
  console.log(
    `${result.repo}: ${passed}/${result.steps.length} steps passed in ${Math.round(result.elapsedMs / 1000)} s; ` +
      `models: ${models}; video: ${video}; proof: output/proof/${owner}__${repo}/`,
  );
  if (failed.length > 0) console.log(`  failed: ${failed.map((entry) => `${entry.step} ${entry.name}`).join("; ")}`);
  return result;
}

const inputs = process.argv.slice(2);
if (inputs.length === 0) {
  console.error("Usage: node scripts/e2e.mjs <owner/repo|local/self> [<owner/repo>...]");
  process.exit(2);
}

const browser = await chromium.launch({
  headless: true,
  args: ["--autoplay-policy=no-user-gesture-required"],
});
let failures = 0;
try {
  for (const input of inputs) {
    try {
      const result = await runRepo(browser, input);
      failures += result.steps.filter((entry) => !entry.pass).length;
    } catch (error) {
      failures += 1;
      console.log(`${input}: run failed — ${describe(error)}`);
    }
  }
} finally {
  await browser.close();
}
if (failures > 0) process.exitCode = 1;
