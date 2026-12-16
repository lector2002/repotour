import { mkdir, writeFile } from "node:fs/promises";
import { execFileSync, spawn } from "node:child_process";
import { join } from "node:path";
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:4000";
const [mode = "sheet", owner = "expressjs", repo = "express", arg = ""] = process.argv.slice(2);
const OUT = join("output", "video", "stage", `${owner}__${repo}`);
const GPU = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"];

const browser = await chromium.launch({ args: GPU });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.goto(`${BASE}/video-stage/${owner}/${repo}?depth=beginner`, { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.__stage?.ready === true, null, { timeout: 240_000 });
const stage = await page.evaluate(() => ({ totalMs: window.__stage.totalMs, scenes: window.__stage.scenes }));
await mkdir(OUT, { recursive: true });
const grab = async (t) => Buffer.from((await page.evaluate((ms) => window.__stage.frame(ms), t)).split(",")[1], "base64");

if (mode === "sheet") {
  const files = [];
  for (const scene of stage.scenes) {
    for (const pick of scene.durationMs > 9000 ? [0.2, 0.55, 0.9] : [0.35, 0.85]) {
      const t = Math.round(scene.startMs + scene.durationMs * pick);
      const file = join(OUT, `${String(files.length).padStart(2, "0")}-${scene.kind}-${t}.jpg`);
      await writeFile(file, await grab(t));
      files.push(file);
    }
  }
  for (const [name, width] of [["sheet-desktop.jpg", 640], ["sheet-phone.jpg", 390]]) {
    const cols = 3;
    const inputs = files.flatMap((file) => ["-i", file]);
    const scaled = files.map((_, i) => `[${i}:v]scale=${width}:-1[v${i}]`).join(";");
    const layout = files.map((_, i) => {
      const c = i % cols;
      const r = Math.floor(i / cols);
      return `${c ? Array.from({ length: c }, () => "w0").join("+") : "0"}_${r ? Array.from({ length: r }, () => "h0").join("+") : "0"}`;
    });
    const filter = `${scaled};${files.map((_, i) => `[v${i}]`).join("")}xstack=inputs=${files.length}:layout=${layout.join("|")}:fill=black`;
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-filter_complex", filter, "-frames:v", "1", "-q:v", "3", join(OUT, name)]);
  }
  console.log(`sheet: ${files.length} frames, total ${(stage.totalMs / 1000).toFixed(1)} s, ${stage.scenes.map((s) => s.kind).join(" > ")}`);
} else {
  const ranges = (arg || "title:0:5000,big-picture:0:6000,main-flow:0:4000").split(",");
  const out = join(OUT, "clip.mp4");
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", "30", "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", out]);
  const started = Date.now();
  let frames = 0;
  for (const range of ranges) {
    const [kind, from, to] = range.split(":");
    const scene = stage.scenes.find((entry) => entry.kind === kind);
    if (!scene) continue;
    for (let t = Number(from); t < Math.min(Number(to), scene.durationMs); t += 1000 / 30) {
      ff.stdin.write(await grab(scene.startMs + t));
      frames += 1;
    }
  }
  ff.stdin.end();
  await new Promise((resolve) => ff.on("close", resolve));
  console.log(`clip: ${out}, ${frames} frames, ${((Date.now() - started) / frames).toFixed(1)} ms/frame`);
}
console.log(errors.length ? `page errors: ${errors.join(" | ")}` : "no page errors");
await browser.close();
