import { COLORS, drawBackground, drawProgress, drawWordmark } from "./canvasDraw";
import {
  drawBigPictureScene,
  drawMainFlowScene,
  drawStepScene,
  drawStoryScene,
  drawSummaryScene,
  drawTitleScene,
} from "./canvasScenes";
import type { LoadedFonts } from "./fonts";
import { CROSSFADE_MS, FRAME_HEIGHT, FRAME_WIDTH, type Scene } from "./layout";
import type { PreparedTour } from "./prepare";

let scratch: HTMLCanvasElement | null = null;

function scratchContext(): CanvasRenderingContext2D | null {
  if (typeof document === "undefined") return null;
  if (!scratch) {
    scratch = document.createElement("canvas");
    scratch.width = FRAME_WIDTH;
    scratch.height = FRAME_HEIGHT;
  }
  const next = scratch.getContext("2d");
  if (next) next.setTransform(1, 0, 0, 1, 0, 0);
  return next;
}

function sceneIndexAt(scenes: Scene[], time: number): number {
  for (let index = 0; index < scenes.length; index += 1) {
    const scene = scenes[index];
    if (!scene) continue;
    if (time < scene.startMs + scene.durationMs || index === scenes.length - 1) return index;
  }
  return Math.max(scenes.length - 1, 0);
}

function drawScene(
  ctx: CanvasRenderingContext2D,
  prepared: PreparedTour,
  fonts: LoadedFonts,
  scene: Scene | undefined,
  localMs: number,
  globalMs: number,
): void {
  if (!scene) return;
  if (scene.kind === "title") {
    drawTitleScene(ctx, prepared, fonts, localMs, scene.durationMs);
  } else if (scene.kind === "story") {
    drawStoryScene(ctx, prepared, fonts, localMs, scene.durationMs);
  } else if (scene.kind === "big-picture") {
    drawBigPictureScene(ctx, prepared, fonts, localMs, scene.durationMs, globalMs);
  } else if (scene.kind === "main-flow") {
    drawMainFlowScene(ctx, prepared, fonts, localMs, globalMs);
  } else if (scene.kind === "steps") {
    const stepIndex = prepared.timeline.scenes
      .filter((entry) => entry.kind === "steps")
      .findIndex((entry) => entry === scene);
    drawStepScene(ctx, prepared, fonts, stepIndex >= 0 ? stepIndex : 0, localMs);
  } else {
    drawSummaryScene(ctx, prepared, fonts, localMs, globalMs);
  }
}

export function renderFrame(ctx: CanvasRenderingContext2D, prepared: PreparedTour, fonts: LoadedFonts, tMs: number): void {
  const { scenes, totalMs } = prepared.timeline;
  const time = Math.min(Math.max(tMs, 0), totalMs);
  const index = sceneIndexAt(scenes, time);
  const scene = scenes[index];
  const localMs = scene ? Math.min(Math.max(time - scene.startMs, 0), scene.durationMs) : 0;
  const previous = index > 0 ? scenes[index - 1] : undefined;

  drawBackground(ctx);

  const fadeT = index > 0 && previous ? Math.min(localMs / CROSSFADE_MS, 1) : 1;
  if (fadeT >= 1 || !previous) {
    drawScene(ctx, prepared, fonts, scene, localMs, time);
  } else {
    const previousLocal = Math.max(previous.durationMs - (CROSSFADE_MS - localMs), 0);
    drawScene(ctx, prepared, fonts, previous, previousLocal, previous.startMs + previousLocal);
    const layer = scratchContext();
    if (layer) {
      drawScene(layer, prepared, fonts, scene, localMs, time);
      ctx.save();
      ctx.globalAlpha = fadeT;
      ctx.drawImage(layer.canvas, 0, 0);
      ctx.restore();
    } else {
      drawScene(ctx, prepared, fonts, scene, localMs, time);
    }
  }

  drawWordmark(ctx, fonts);
  drawProgress(ctx, totalMs > 0 ? time / totalMs : 1);

  const fadeIn = Math.min(time / 320, 1);
  const fadeOut = Math.min((totalMs - time) / 420, 1);
  const veil = 1 - Math.min(fadeIn, fadeOut);
  if (veil > 0) {
    ctx.save();
    ctx.globalAlpha = veil;
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
    ctx.restore();
  }
}
