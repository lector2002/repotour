import { spawn } from "node:child_process";
import { once } from "node:events";
import type { Browser, Page } from "playwright";
import { chromium } from "playwright";
import { ffmpegArgs, ffmpegPath } from "./ffmpeg";

const FPS = 30;
const GPU_ARGS = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"];
const READY_TIMEOUT_MS = 120_000;

type StageWindow = {
  __stage?: {
    ready: boolean;
    totalMs: number;
    scenes: unknown[];
    frame: (tMs: number) => string;
  };
};

export type StageInfo = { totalMs: number };

export type StageContext = {
  browser: Browser;
  page: Page;
  stage: StageInfo;
};

export async function openStage(
  origin: string,
  owner: string,
  repo: string,
  gpu: boolean,
  signal?: AbortSignal,
): Promise<StageContext> {
  const browser = await chromium.launch({ args: gpu ? GPU_ARGS : [] });
  const onAbort = () => {
    void browser.close().catch(() => undefined);
  };
  if (signal) {
    if (signal.aborted) {
      await browser.close().catch(() => undefined);
      throw new Error("Render canceled.");
    }
    signal.addEventListener("abort", onAbort, { once: true });
  }
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    const url = `${origin}/video-stage/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(
      () => (window as unknown as StageWindow).__stage?.ready === true || document.body?.innerText.includes("could not"),
      null,
      { timeout: READY_TIMEOUT_MS },
    );
    if (signal?.aborted) throw new Error("Render canceled.");
    const stage = await page.evaluate(() => {
      const hook = (window as unknown as StageWindow).__stage;
      if (!hook?.ready) return null;
      return { totalMs: hook.totalMs };
    });
    if (!stage) throw new Error("The stage could not load.");
    return { browser, page, stage };
  } catch (error) {
    await browser.close().catch(() => undefined);
    throw error;
  } finally {
    signal?.removeEventListener("abort", onAbort);
  }
}

export async function openStageWithRetry(
  origin: string,
  owner: string,
  repo: string,
  signal?: AbortSignal,
): Promise<StageContext> {
  try {
    return await openStage(origin, owner, repo, true, signal);
  } catch (error) {
    if (signal?.aborted) throw error;
    return openStage(origin, owner, repo, false, signal);
  }
}

export async function grabFrame(page: Page, tMs: number): Promise<Buffer> {
  const dataUrl = await page.evaluate((t) => (window as unknown as StageWindow).__stage!.frame(t), tMs);
  const comma = dataUrl.indexOf(",");
  if (comma < 0) throw new Error("The stage did not return a JPEG frame.");
  return Buffer.from(dataUrl.slice(comma + 1), "base64");
}

async function writeFrame(stream: NodeJS.WritableStream, frame: Buffer): Promise<void> {
  if (!stream.write(frame)) await once(stream, "drain");
}

export type CaptureInput = {
  context: StageContext;
  output: string;
  onFrames: (done: number, total: number) => void;
  onEncode: () => void;
  signal?: AbortSignal;
};

export async function captureAndEncode(input: CaptureInput): Promise<void> {
  const { context, output, onFrames, onEncode, signal } = input;
  const totalMs = context.stage.totalMs;
  const frameCount = Math.max(0, Math.ceil(totalMs / (1000 / FPS)));
  const ffmpeg = spawn(ffmpegPath(), ffmpegArgs({ output }), { stdio: ["pipe", "ignore", "pipe"] });
  let stderr = "";
  ffmpeg.stderr.on("data", (chunk: Buffer) => {
    stderr += chunk.toString("utf8");
  });

  const killFfmpeg = () => {
    if (ffmpeg.exitCode === null) ffmpeg.kill("SIGKILL");
  };
  const onAbort = () => killFfmpeg();
  if (signal) {
    if (signal.aborted) {
      killFfmpeg();
      throw new Error("Render canceled.");
    }
    signal.addEventListener("abort", onAbort, { once: true });
  }

  const closed = new Promise<number>((resolve) => {
    ffmpeg.on("close", (code) => resolve(code ?? 1));
  });

  try {
    for (let index = 0; index < frameCount; index += 1) {
      if (signal?.aborted) throw new Error("Render canceled.");
      const t = (index * 1000) / FPS;
      if (t >= totalMs) break;
      const frame = await grabFrame(context.page, t);
      await writeFrame(ffmpeg.stdin, frame);
      onFrames(index + 1, frameCount);
    }
    onEncode();
    ffmpeg.stdin.end();
    const code = await closed;
    if (signal?.aborted) throw new Error("Render canceled.");
    if (code !== 0) {
      const tail = stderr.trim().split("\n").pop() ?? "";
      throw new Error(`ffmpeg exited with code ${code}${tail ? `: ${tail}` : ""}`);
    }
  } catch (error) {
    killFfmpeg();
    ffmpeg.stdin.destroy();
    throw error;
  } finally {
    signal?.removeEventListener("abort", onAbort);
  }
}
