import { access, mkdir, rm } from "node:fs/promises";
import type { SimpleSceneRecord } from "@/contracts";
import { friendlyApiMessage, NexusApiError } from "@/server/nexus/client";
import { generateSimpleScene, NoTourError, readSimpleScene } from "@/server/simple/scene";
import { captureAndEncode, openStageWithRetry } from "./capture";
import { videoDir, videoOutputPath } from "./paths";

export type RenderProgress =
  | { phase: "scene" }
  | { phase: "stage" }
  | { phase: "frames"; done: number; total: number }
  | { phase: "encode" }
  | { phase: "done" };

export type RenderInput = {
  owner: string;
  repo: string;
  origin: string;
  onProgress?: (progress: RenderProgress) => void;
  signal?: AbortSignal;
};

export type RenderResult = {
  path: string;
  notice: string | null;
  durationMs: number;
  generatedAt: number;
};

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function sceneErrorMessage(error: unknown): string {
  if (error instanceof NexusApiError) return friendlyApiMessage(error);
  if (error instanceof NoTourError) return "This repo has no tour yet. Open it on RepoTour first.";
  return "The picture could not be drawn. Try again in a minute.";
}

export async function renderVideo(input: RenderInput): Promise<RenderResult> {
  const { owner, repo, origin, signal } = input;
  const progress = (event: RenderProgress) => input.onProgress?.(event);
  if (signal?.aborted) throw new Error("Render canceled.");

  progress({ phase: "scene" });
  let record: SimpleSceneRecord | null = await readSimpleScene(owner, repo);
  if (!record) {
    try {
      record = await generateSimpleScene(owner, repo);
    } catch (error) {
      throw new Error(sceneErrorMessage(error));
    }
  }
  if (!record) throw new Error("This repo has no tour yet. Open it on RepoTour first.");
  if (signal?.aborted) throw new Error("Render canceled.");

  const output = videoOutputPath(owner, repo, record.sha, record.generatedAt);
  if (await exists(output)) {
    progress({ phase: "done" });
    return { path: output, notice: null, durationMs: 0, generatedAt: record.generatedAt };
  }

  progress({ phase: "stage" });
  const context = await openStageWithRetry(origin, owner, repo, signal);
  let started = false;
  try {
    if (signal?.aborted) throw new Error("Render canceled.");
    await mkdir(videoDir(owner, repo, record.sha), { recursive: true });
    started = true;
    await captureAndEncode({
      context,
      output,
      signal,
      onFrames: (done, total) => progress({ phase: "frames", done, total }),
      onEncode: () => progress({ phase: "encode" }),
    });
    progress({ phase: "done" });
    return { path: output, notice: null, durationMs: context.stage.totalMs, generatedAt: record.generatedAt };
  } catch (error) {
    if (started) {
      await rm(output, { force: true }).catch(() => undefined);
    }
    throw error;
  } finally {
    await context.browser.close().catch(() => undefined);
  }
}
