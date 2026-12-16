import * as THREE from "three";
import type { TourSpec, VideoScript } from "@/contracts";
import { providerLabel } from "@/features/nexus/provider";
import type { Depth } from "@/features/player/types";
import { loadFonts, type LoadedFonts } from "@/features/video/fonts";
import type { Slot } from "@/features/video/layout";
import { FRAME_H, FRAME_W } from "./layout";
import { drawEndCard, drawLabel } from "./overlay";
import { buildPlan } from "./plan";
import { buildTimeline, type Scene } from "./timeline";
import { buildWorld } from "./world";

export type Stage = {
  frame: (tMs: number) => string;
  totalMs: number;
  scenes: Scene[];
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
  const timeline = buildTimeline(plan, data.durations);
  const world = buildWorld(plan, timeline);
  const credit = creditFor(data.script);

  const glCanvas = document.createElement("canvas");
  glCanvas.width = FRAME_W;
  glCanvas.height = FRAME_H;
  const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(FRAME_W, FRAME_H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const ctx = outCanvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available.");

  const frame = (tMs: number): string => {
    const state = world.update(tMs);
    renderer.render(world.scene, world.camera);
    ctx.clearRect(0, 0, FRAME_W, FRAME_H);
    ctx.drawImage(glCanvas, 0, 0);
    for (const label of state.labels) drawLabel(ctx, label, loaded.sans);
    drawEndCard(ctx, state.endCard, plan.repo, credit, loaded.sans);
    return outCanvas.toDataURL("image/jpeg", 0.92);
  };
  frame(0);
  return { frame, totalMs: timeline.totalMs, scenes: timeline.scenes, slots: timeline.slots };
}
