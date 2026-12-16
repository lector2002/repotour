import { mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:4000";
const [owner = "expressjs", repo = "express", depth = "beginner"] = process.argv.slice(2);
const OUT = join("output", "video", "frames", `${owner}__${repo}`, depth);

const results = [];
function record(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

function sampleTimes(scenes) {
  const times = [];
  for (const scene of scenes) {
    const picks = scene.durationMs > 9000 ? [0.3, 0.65, 0.95] : [0.45, 0.92];
    for (const pick of picks) times.push({ kind: scene.kind, t: Math.round(scene.startMs + scene.durationMs * pick) });
  }
  return times;
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.goto(`${BASE}/tour/${owner}/${repo}`, { waitUntil: "domcontentloaded" });
await page.getByRole("button", { name: "Make video", exact: true }).first().click();
const dialog = page.getByRole("dialog", { name: "Make video" });
await dialog.waitFor({ state: "visible", timeout: 15_000 });
if (depth !== "beginner") {
  const label = depth[0].toUpperCase() + depth.slice(1);
  await dialog.getByRole("radio", { name: label }).or(dialog.getByRole("button", { name: label })).first().click().catch(() => {});
}
await dialog.getByRole("button", { name: "Render", exact: true }).click();
await page.waitForFunction(() => typeof window.__repotourPreview === "function", null, { timeout: 180_000 });
const scenes = await page.evaluate(() => window.__repotourScenes);
await dialog.getByRole("button", { name: "Cancel" }).click().catch(() => {});

await mkdir(OUT, { recursive: true });
const total = scenes.reduce((max, scene) => Math.max(max, scene.startMs + scene.durationMs), 0);
record("total length 60 to 90 s", total >= 60_000 && total <= 90_000, `${(total / 1000).toFixed(1)} s`);
record("scene order starts with title, ends with summary", scenes[0]?.kind === "title" && scenes.at(-1)?.kind === "summary", scenes.map((s) => s.kind).join(" > "));

const files = [];
for (const [index, { kind, t }] of sampleTimes(scenes).entries()) {
  const url = await page.evaluate((ms) => window.__repotourPreview(ms), t);
  const file = join(OUT, `${String(index).padStart(2, "0")}-${kind}-${t}.png`);
  await writeFile(file, Buffer.from(url.split(",")[1], "base64"));
  files.push(file);
}
const size = await page.evaluate(async (ms) => {
  const img = new Image();
  img.src = window.__repotourPreview(ms);
  await img.decode();
  return { width: img.naturalWidth, height: img.naturalHeight };
}, 1000);
record("frame is 1920x1080", size.width === 1920 && size.height === 1080, `${size.width}x${size.height}`);
record("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();

const cols = 3;
const rows = Math.ceil(files.length / cols);
for (const [name, width] of [["sheet-desktop.png", 640], ["sheet-phone.png", 390]]) {
  const inputs = files.flatMap((file) => ["-i", file]);
  const scaled = files.map((_, i) => `[${i}:v]scale=${width}:-1[v${i}]`).join(";");
  const layout = files.map((_, i) => `${(i % cols)}_${Math.floor(i / cols)}`).map((cell) => {
    const [c, r] = cell.split("_").map(Number);
    return `${c === 0 ? "0" : Array.from({ length: c }, () => "w0").join("+")}_${r === 0 ? "0" : Array.from({ length: r }, () => "h0").join("+")}`;
  });
  const filter = `${scaled};${files.map((_, i) => `[v${i}]`).join("")}xstack=inputs=${files.length}:layout=${layout.join("|")}:fill=black`;
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-filter_complex", filter, "-frames:v", "1", join(OUT, name)]);
}
console.log(`frames: ${files.length}; sheets in ${OUT}`);
const failed = results.filter((entry) => !entry.pass).length;
console.log(`${results.length - failed}/${results.length} PASS`);
process.exit(failed ? 1 : 0);
