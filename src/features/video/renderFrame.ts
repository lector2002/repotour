import type { PreparedTour } from "./prepare";
import {
  COLORS,
  FRAME_HEIGHT,
  FRAME_WIDTH,
  MONO,
  SANS,
  fillRoundRect,
  wrapText,
  type Camera,
} from "./canvasDraw";
import { drawCaption, drawCodeCard, drawMap, drawWordmark } from "./canvasScenes";
import { segmentAt } from "./timeline";

export const CAMERA_EASE_MS = 900;
export const CROSSFADE_MS = 500;

export function drawIntro(ctx: CanvasRenderingContext2D, prepared: PreparedTour, progress: number): void {
  const rise = (1 - progress) * 12;
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.globalAlpha = 0.7;
  ctx.fillStyle = COLORS.accent;
  ctx.font = `11px ${MONO}`;
  ctx.fillText("A GUIDED TOUR", FRAME_WIDTH / 2, 300 + rise);
  ctx.globalAlpha = 1;
  ctx.fillStyle = COLORS.text;
  ctx.font = `700 46px ${SANS}`;
  ctx.fillText(prepared.title, FRAME_WIDTH / 2, 356 + rise);
  ctx.fillStyle = COLORS.muted;
  ctx.font = `16px ${SANS}`;
  const lines = wrapText(ctx, prepared.overview, 760, 2);
  lines.forEach((line, index) => ctx.fillText(line, FRAME_WIDTH / 2, 410 + rise + index * 24));
  ctx.fillStyle = COLORS.raised;
  ctx.fillRect(FRAME_WIDTH / 2 - 30, 468, 60, 2);
  ctx.restore();
}

export function drawOutro(ctx: CanvasRenderingContext2D, prepared: PreparedTour, progress: number): void {
  const rise = (1 - progress) * 12;
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  fillRoundRect(ctx, FRAME_WIDTH / 2 - 9, 296 + rise, 18, 18, 5, COLORS.accent);
  ctx.fillStyle = COLORS.text;
  ctx.font = `700 36px ${SANS}`;
  ctx.fillText("RepoTour", FRAME_WIDTH / 2, 352 + rise);
  ctx.fillStyle = COLORS.muted;
  ctx.font = `15px ${SANS}`;
  ctx.fillText("Made with RepoTour · routed by Fireworks Nexus", FRAME_WIDTH / 2, 396 + rise);
  ctx.font = `11px ${MONO}`;
  ctx.globalAlpha = 0.7;
  ctx.fillText(prepared.title, FRAME_WIDTH / 2, 436 + rise);
  ctx.restore();
}

function cameraAt(prepared: PreparedTour, stepPosition: number, localMs: number): Camera {
  const step = prepared.steps.find((entry) => entry.position === stepPosition);
  const target = step ? step.focus : prepared.overviewCamera;
  const previousStep = prepared.steps.find((entry) => entry.position === stepPosition - 1);
  if (!previousStep || localMs >= CAMERA_EASE_MS) return target;
  const from = previousStep.focus;
  const eased = 1 - Math.pow(1 - localMs / CAMERA_EASE_MS, 3);
  return {
    x: from.x + (target.x - from.x) * eased,
    y: from.y + (target.y - from.y) * eased,
    scale: from.scale + (target.scale - from.scale) * eased,
  };
}

export function drawStepScene(
  ctx: CanvasRenderingContext2D,
  prepared: PreparedTour,
  position: number,
  localMs: number,
  timeMs: number,
): void {
  const step = prepared.steps.find((entry) => entry.position === position);
  if (!step) return;
  drawMap(ctx, prepared, cameraAt(prepared, position, localMs), step.moduleId, step.edge, timeMs);
  drawCodeCard(ctx, step.code);
  drawCaption(ctx, step, Math.min(Math.max((localMs - 250) / 450, 0), 1));
}

function drawBackground(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
  const glow = ctx.createRadialGradient(FRAME_WIDTH * 0.18, 0, 40, FRAME_WIDTH * 0.18, 0, 620);
  glow.addColorStop(0, "rgba(94, 234, 212, 0.10)");
  glow.addColorStop(1, "rgba(94, 234, 212, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
}

function drawScene(ctx: CanvasRenderingContext2D, prepared: PreparedTour, position: number, localMs: number, timeMs: number): void {
  const segment = prepared.timeline.segments[position];
  if (!segment) return;
  drawBackground(ctx);
  if (segment.kind === "intro") {
    drawIntro(ctx, prepared, Math.min(localMs / segment.durationMs, 1));
  } else if (segment.kind === "outro") {
    drawOutro(ctx, prepared, Math.min(localMs / segment.durationMs, 1));
  } else {
    drawStepScene(ctx, prepared, segment.position, localMs, timeMs);
  }
}

let scratch: HTMLCanvasElement | null = null;

function scratchContext(ctx: CanvasRenderingContext2D): CanvasRenderingContext2D | null {
  if (typeof document === "undefined") return null;
  if (!scratch) {
    scratch = document.createElement("canvas");
    scratch.width = FRAME_WIDTH;
    scratch.height = FRAME_HEIGHT;
  }
  const next = scratch.getContext("2d");
  if (next) next.setTransform(1, 0, 0, 1, 0, 0);
  void ctx;
  return next;
}

function locate(prepared: PreparedTour, time: number): { position: number; localMs: number } {
  const point = segmentAt(prepared.timeline, time);
  return { position: point.position, localMs: point.localMs };
}

export function renderFrame(ctx: CanvasRenderingContext2D, prepared: PreparedTour, tMs: number): void {
  const { timeline } = prepared;
  const time = Math.min(Math.max(tMs, 0), timeline.totalMs);
  const { position, localMs } = locate(prepared, time);
  const fadeT = position > 0 ? Math.min(localMs / CROSSFADE_MS, 1) : 1;

  if (fadeT >= 1) {
    drawScene(ctx, prepared, position, localMs, time);
  } else {
    const layer = scratchContext(ctx);
    const previous = timeline.segments[position - 1];
    const previousLocal = previous
      ? Math.max(previous.durationMs - (CROSSFADE_MS - localMs), 0)
      : 0;
    if (layer) {
      drawScene(layer, prepared, position, localMs, time);
      drawScene(ctx, prepared, position - 1, previousLocal, time);
      ctx.save();
      ctx.globalAlpha = fadeT;
      ctx.drawImage(layer.canvas, 0, 0);
      ctx.restore();
    } else {
      drawScene(ctx, prepared, position, localMs, time);
    }
  }

  const ratio = timeline.totalMs > 0 ? time / timeline.totalMs : 1;
  drawWordmark(ctx, `${prepared.title} · ${prepared.depth}`);
  ctx.fillStyle = COLORS.raised;
  ctx.fillRect(0, FRAME_HEIGHT - 5, FRAME_WIDTH, 5);
  ctx.fillStyle = COLORS.accent;
  ctx.fillRect(0, FRAME_HEIGHT - 5, FRAME_WIDTH * ratio, 5);

  const fadeIn = Math.min(time / 320, 1);
  const fadeOut = Math.min((timeline.totalMs - time) / 420, 1);
  const veil = 1 - Math.min(fadeIn, fadeOut);
  if (veil > 0) {
    ctx.save();
    ctx.globalAlpha = veil;
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
    ctx.restore();
  }
}
