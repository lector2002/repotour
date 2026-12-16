import type { TourSpec, VideoScript } from "@/contracts";
import { providerLabel } from "@/features/nexus/provider";
import type { Depth } from "@/features/player/types";
import { loadFonts, type LoadedFonts } from "@/features/video/fonts";
import type { Slot } from "@/features/video/layout";
import { drawFrame } from "./draw";
import { tileRects } from "./geometry";
import { frameAt } from "./motion";
import { buildPlan } from "./plan";
import { buildFlatTimeline, type FlatScene } from "./timeline";

export type Stage = {
  frame: (tMs: number) => string;
  totalMs: number;
  scenes: FlatScene[];
  slots: Slot[];
};

export type StageData = {
  spec: TourSpec;
  script: VideoScript;
  depth: Depth;
  durations?: Record<string, number>;
};

export function creditFor(script: VideoScript): string {
  return script.provider ? `Made with RepoTour, written by ${providerLabel(script)}` : "Made with RepoTour, routed by Fireworks Nexus";
}

export async function buildStage(outCanvas: HTMLCanvasElement, data: StageData, fonts?: LoadedFonts): Promise<Stage> {
  const loaded = fonts ?? (await loadFonts());
  const plan = buildPlan(data.script, data.depth, { owner: data.spec.meta.owner, repo: data.spec.meta.repo });
  const timeline = buildFlatTimeline(plan, data.durations);
  const rects = tileRects(plan.tiles.length);
  const credit = creditFor(data.script);
  const ctx = outCanvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available.");

  const frame = (tMs: number): string => {
    drawFrame(ctx, plan, rects, frameAt(timeline, plan.tiles.length, tMs), credit, loaded);
    return outCanvas.toDataURL("image/jpeg", 0.92);
  };
  frame(0);
  return { frame, totalMs: timeline.totalMs, scenes: timeline.scenes, slots: timeline.slots };
}
