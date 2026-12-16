import { mkdir, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:4000";
const [owner = "expressjs", repo = "express", out = "output/video/sample-15s.mp4", spec = "title:0:4500,big-picture:0:6000,main-flow:0:4500"] =
  process.argv.slice(2);
const FPS = 30;
const TMP = join("output", "video", "clip-frames");

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(`${BASE}/tour/${owner}/${repo}`, { waitUntil: "domcontentloaded" });
await page.getByRole("button", { name: "Make video", exact: true }).first().click();
const dialog = page.getByRole("dialog", { name: "Make video" });
await dialog.getByRole("button", { name: "Render", exact: true }).click();
await page.waitForFunction(() => typeof window.__repotourPreview === "function", null, { timeout: 180_000 });
const scenes = await page.evaluate(() => window.__repotourScenes);
await dialog.getByRole("button", { name: "Cancel" }).click().catch(() => {});

await rm(TMP, { recursive: true, force: true });
await mkdir(TMP, { recursive: true });
let index = 0;
for (const part of spec.split(",")) {
  const [kind, from, to] = part.split(":");
  const scene = scenes.find((entry) => entry.kind === kind);
  if (!scene) continue;
  const end = Math.min(Number(to), scene.durationMs);
  for (let t = Number(from); t < end; t += 1000 / FPS) {
    const url = await page.evaluate((ms) => window.__repotourPreview(ms), scene.startMs + t);
    await writeFile(join(TMP, `${String(index++).padStart(5, "0")}.png`), Buffer.from(url.split(",")[1], "base64"));
  }
}
await browser.close();
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(TMP, "%05d.png"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", out]);
await rm(TMP, { recursive: true, force: true });
console.log(`${out}: ${index} frames, ${(index / FPS).toFixed(1)} s`);
