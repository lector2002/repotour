import { access, mkdir, rm, writeFile } from "node:fs/promises";
import type { VideoScript } from "@/contracts";
import type { Depth } from "@/features/player/types";
import { latestTourSha } from "@/server/analyze/store";
import { captureAndEncode, openStageWithRetry } from "./capture";
import type { NarrationLine } from "./narration";
import { subtitlePath, videoDir, videoOutputPath } from "./paths";
import { ensureVideoScript } from "./scriptReuse";
import { VIDEO_SCRIPT_VERSION } from "./script";
import { toVtt } from "./subtitles";
import { generateVoice, narrationLines } from "./voice";

const VOICE_NOTICE = "The voice could not be made, so this video is silent. Turn on subtitles in the player to read the words.";

export type RenderProgress =
  | { phase: "script" }
  | { phase: "voice" }
  | { phase: "stage" }
  | { phase: "frames"; done: number; total: number }
  | { phase: "encode" }
  | { phase: "done" };

export type RenderInput = {
  owner: string;
  repo: string;
  depth: Depth;
  voice: boolean;
  origin: string;
  onProgress?: (progress: RenderProgress) => void;
  signal?: AbortSignal;
};

export type RenderResult = {
  path: string;
  notice: string | null;
  durationMs: number;
};

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function voiceLines(
  owner: string,
  repo: string,
  sha: string,
  script: VideoScript,
  depth: Depth,
): Promise<{ lines: NarrationLine[]; notice: string | null }> {
  try {
    const generated = await generateVoice(owner, repo, sha, script, depth);
    return { lines: generated.map((line) => ({ key: line.key, wav: line.wav })), notice: null };
  } catch {
    return { lines: [], notice: VOICE_NOTICE };
  }
}

export async function renderVideo(input: RenderInput): Promise<RenderResult> {
  const { owner, repo, depth, voice, origin, signal } = input;
  const progress = (event: RenderProgress) => input.onProgress?.(event);
  if (signal?.aborted) throw new Error("Render canceled.");

  const sha = await latestTourSha(owner, repo);
  if (!sha) throw new Error("No tour yet for this repository.");

  const output = videoOutputPath(owner, repo, sha, depth, voice, VIDEO_SCRIPT_VERSION);
  if (await exists(output)) {
    progress({ phase: "done" });
    return { path: output, notice: null, durationMs: 0 };
  }

  progress({ phase: "script" });
  const { script, notice: scriptNotice } = await ensureVideoScript(owner, repo);
  if (signal?.aborted) throw new Error("Render canceled.");

  let lines: NarrationLine[] = [];
  let notice = scriptNotice;
  if (voice) {
    progress({ phase: "voice" });
    const reply = await voiceLines(owner, repo, sha, script, depth);
    lines = reply.lines;
    notice = reply.notice ?? notice;
    if (signal?.aborted) throw new Error("Render canceled.");
  }

  progress({ phase: "stage" });
  const context = await openStageWithRetry(origin, owner, repo, depth, lines.length > 0, signal);
  let started = false;
  try {
    if (signal?.aborted) throw new Error("Render canceled.");
    await mkdir(videoDir(owner, repo, sha), { recursive: true });
    started = true;
    await captureAndEncode({
      context,
      output,
      lines,
      signal,
      onFrames: (done, total) => progress({ phase: "frames", done, total }),
      onEncode: () => progress({ phase: "encode" }),
    });
    await writeFile(subtitlePath(output), toVtt(narrationLines(script, depth, { owner, repo }), context.stage.slots), "utf8");
    progress({ phase: "done" });
    return { path: output, notice, durationMs: context.stage.totalMs };
  } catch (error) {
    if (started) {
      await rm(output, { force: true }).catch(() => undefined);
      await rm(subtitlePath(output), { force: true }).catch(() => undefined);
    }
    throw error;
  } finally {
    await context.browser.close().catch(() => undefined);
  }
}
