import { mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:4000";
const [owner = "expressjs", repo = "express"] = process.argv.slice(2);
const OUT = join("output", "video", "renders");

const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.goto(`${BASE}/tour/${owner}/${repo}`, { waitUntil: "domcontentloaded" });
await page.getByRole("button", { name: "Make video", exact: true }).first().click();
const dialog = page.getByRole("dialog", { name: "Make video" });
await dialog.waitFor({ state: "visible", timeout: 15_000 });
const startedAt = Date.now();
await dialog.getByRole("button", { name: "Render", exact: true }).click();
await page.locator('[data-video-phase="recording"], [data-video-phase="done"]').first().waitFor({ state: "visible", timeout: 180_000 });
const prepMs = Date.now() - startedAt;
await page.locator('[data-video-phase="done"]').waitFor({ state: "visible", timeout: 240_000 });
const totalMs = Date.now() - startedAt;
const notice = await dialog.innerText();
const { b64, mime } = await page.evaluate(async () => {
  const link = document.querySelector("[data-video-download]");
  const blob = await (await fetch(link.href)).blob();
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { b64: btoa(binary), mime: blob.type };
});
await browser.close();

await mkdir(OUT, { recursive: true });
const file = join(OUT, `${owner}__${repo}.${mime.includes("mp4") ? "mp4" : "webm"}`);
await writeFile(file, Buffer.from(b64, "base64"));
const probe = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height:format=duration", "-of", "compact", file]).toString().trim();
console.log(JSON.stringify({ file, mime, prepS: prepMs / 1000, totalS: totalMs / 1000, errors, voiceNotice: /captions only|simpler script/i.test(notice) }));
console.log(probe);
