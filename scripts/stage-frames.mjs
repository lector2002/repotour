import { mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:4000";
const [mode = "sheet", owner = "expressjs", repo = "express", arg = ""] = process.argv.slice(2);
const OUT = join("output", "video", "stage", `${owner}__${repo}`);
const GPU_ARGS = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"];

const browser = await chromium.launch({ args: GPU_ARGS });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.goto(`${BASE}/video-stage/${owner}/${repo}`, { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.__stage?.ready === true, null, { timeout: 240_000 });
const stage = await page.evaluate(() => ({ totalMs: window.__stage.totalMs, scenes: window.__stage.scenes }));
await mkdir(OUT, { recursive: true });
const grab = async (t) => Buffer.from((await page.evaluate((ms) => window.__stage.frame(ms), t)).split(",")[1], "base64");

if (mode === "sheet") {
  const files = [];
  for (const beat of stage.scenes) {
    const t = beat.kind === "step" ? beat.startMs + beat.durationMs - 200 : beat.startMs + beat.durationMs / 2;
    const file = join(OUT, `${String(files.length).padStart(2, "0")}-${beat.kind}-step${beat.step}-${Math.round(t)}.jpg`);
    await writeFile(file, await grab(Math.round(t)));
    files.push(file);
  }
  for (const [name, width] of [["sheet.jpg", 640]]) {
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
  console.log(`sheet: ${files.length} frames, total ${(stage.totalMs / 1000).toFixed(1)} s, ${stage.scenes.map((b) => b.kind).join(" > ")}`);
} else {
  const ranges = (arg || "open:0:2500,row:0:900,step:0:5000,end:0:2500").split(",");
  const out = join(OUT, "clip.mp4");
  const { spawn } = await import("node:child_process");
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", "30", "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", out]);
  const started = Date.now();
  let frames = 0;
  for (const range of ranges) {
    const [kind, from, to] = range.split(":");
    const beat = stage.scenes.find((entry) => entry.kind === kind);
    if (!beat) continue;
    for (let t = Number(from); t < Math.min(Number(to), beat.durationMs); t += 1000 / 30) {
      ff.stdin.write(await grab(beat.startMs + t));
      frames += 1;
    }
  }
  ff.stdin.end();
  await new Promise((resolve) => ff.on("close", resolve));
  console.log(`clip: ${out}, ${frames} frames, ${((Date.now() - started) / frames).toFixed(1)} ms/frame`);
}
console.log(errors.length ? `page errors: ${errors.join(" | ")}` : "no page errors");
await browser.close();
