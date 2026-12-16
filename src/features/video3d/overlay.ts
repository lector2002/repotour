import { COLORS, drawProgress, drawWordmark, fillRoundRect, strokeRoundRect, truncateToWidth, wrapText } from "@/features/video/canvasDraw";
import type { LoadedFonts } from "@/features/video/fonts";
import { FRAME_HEIGHT, FRAME_WIDTH, type Scene, type Slot } from "@/features/video/layout";
import { captionAtDepth, type PreparedTour } from "./prepare";
import { BAND_TOP, drawStepCodePanel } from "./codePanel";
import { placeLabels, type LabelBox, type LabelRequest, type Rect } from "./labels";
import { drawFlowTrail, flowTrailLabels } from "./trail";

const SUMMARY_LEFT = 860;
const SUMMARY_RIGHT = 1840;
const SUMMARY_WIDTH = SUMMARY_RIGHT - SUMMARY_LEFT;

export function easeCubic(t: number): number {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bx = (s: number) => 0.66 * s * (1 - s) * (1 - s) + 1.08 * s * s * (1 - s) + s * s * s;
  const by = (s: number) => 3 * s - 3 * s * s + s * s * s;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i += 1) {
    const mid = (lo + hi) / 2;
    if (bx(mid) < x) lo = mid;
    else hi = mid;
  }
  return by((lo + hi) / 2);
}

export function slotAt(slots: Slot[], globalMs: number): { slot: Slot; index: number } | null {
  for (let index = 0; index < slots.length; index += 1) {
    const slot = slots[index]!;
    if (globalMs >= slot.startMs && globalMs < slot.startMs + slot.durationMs) return { slot, index };
  }
  const last = slots[slots.length - 1];
  return last ? { slot: last, index: slots.length - 1 } : null;
}

export function sceneSlots(prepared: PreparedTour, scene: Scene): Slot[] {
  const end = scene.startMs + scene.durationMs;
  return prepared.timeline.slots.filter((slot) => slot.startMs >= scene.startMs && slot.startMs < end);
}

export function drawLabels(ctx: CanvasRenderingContext2D, requests: LabelRequest[], fonts: LoadedFonts, masks: Rect[] = []): void {
  if (requests.length === 0) return;
  ctx.save();
  const measured = requests.map((request) => {
    const size = request.size ?? 44;
    ctx.font = `600 ${size}px ${fonts.sans}`;
    return { ...request, width: Math.ceil(ctx.measureText(request.text).width + 44) };
  });
  const boxes: LabelBox[] = placeLabels(measured, BAND_TOP, FRAME_WIDTH, masks);
  for (const box of boxes) {
    ctx.globalAlpha = box.alpha;
    ctx.fillStyle = "rgba(11, 16, 22, 0.85)";
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.width, box.height, 14);
    ctx.fill();
    ctx.font = `600 ${box.size}px ${fonts.sans}`;
    ctx.fillStyle = COLORS.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(box.text, box.x + box.width / 2, box.y + box.height / 2 + 1);
  }
  ctx.restore();
}

function drawCaptionBand(ctx: CanvasRenderingContext2D, text: string, fonts: LoadedFonts, alpha: number): void {
  if (!text.trim() || alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(Math.max(alpha, 0), 1);
  ctx.fillStyle = "rgba(11, 16, 22, 0.8)";
  ctx.fillRect(0, BAND_TOP, FRAME_WIDTH, FRAME_HEIGHT - BAND_TOP);
  ctx.font = `600 56px ${fonts.sans}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = COLORS.text;
  const lines = wrapText(ctx, text, 1600, 2);
  const startY = BAND_TOP + (FRAME_HEIGHT - BAND_TOP - 10) / 2 - (lines.length - 1) * 34;
  lines.forEach((line, index) => ctx.fillText(line, FRAME_WIDTH / 2, startY + index * 68));
  ctx.restore();
}

function drawTitleOverlay(ctx: CanvasRenderingContext2D, prepared: PreparedTour, fonts: LoadedFonts, localMs: number, durationMs: number): void {
  const intro = Math.min(localMs / 300, 1);
  const rise = (1 - intro) * 24;
  const fadeOut = 1 - Math.max(0, (localMs - (durationMs - 300)) / 300);
  const alpha = intro * fadeOut;
  if (alpha <= 0) return;

  ctx.save();
  ctx.globalAlpha = alpha * 0.45;
  ctx.fillStyle = "rgba(11, 16, 22, 0.55)";
  ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
  ctx.globalAlpha = alpha;
  ctx.textBaseline = "middle";

  const centerX = Math.round((FRAME_WIDTH * 2) / 3 / 2) + 40;
  ctx.textAlign = "center";

  ctx.fillStyle = COLORS.text;
  ctx.font = `600 112px ${fonts.sans}`;
  const title = `${prepared.owner}/${prepared.repo}`;
  ctx.fillText(truncateToWidth(ctx, title, 1150), centerX, 380 + rise);

  ctx.fillStyle = COLORS.secondary;
  ctx.font = `400 56px ${fonts.body}`;
  const tagline = captionAtDepth(prepared.tagline, prepared.depth);
  const lines = wrapText(ctx, tagline, 1080, 2);
  const taglineTop = 380 + 56 + 46;
  lines.forEach((line, index) => ctx.fillText(line, centerX, taglineTop + 28 + index * 66 + rise));

  const chipText = `${prepared.fileCount} files`;
  ctx.font = `400 40px ${fonts.mono}`;
  const chipWidth = ctx.measureText(chipText).width + 48;
  const chipY = taglineTop + lines.length * 66 + 34 + rise;
  fillRoundRect(ctx, centerX - chipWidth / 2, chipY, chipWidth, 64, 12, "rgba(23, 28, 36, 0.9)");
  strokeRoundRect(ctx, centerX - chipWidth / 2, chipY, chipWidth, 64, 12, COLORS.hairline);
  ctx.fillStyle = COLORS.accent;
  ctx.fillText(chipText, centerX, chipY + 34);
  ctx.restore();
}

function drawStoryOverlay(ctx: CanvasRenderingContext2D, prepared: PreparedTour, fonts: LoadedFonts, localMs: number): void {
  const alpha = Math.min(localMs / 400, 1);
  drawCaptionBand(ctx, captionAtDepth(prepared.story.caption, prepared.depth), fonts, alpha);
}

const SUMMARY_HEADING = "Want to read the code? Start here";
const SUMMARY_HEADING_SIZES = [64, 52];

export function fitHeadingSize(measure: (size: number) => number, maxWidth: number): number {
  for (const size of SUMMARY_HEADING_SIZES) {
    if (measure(size) <= maxWidth) return size;
  }
  return SUMMARY_HEADING_SIZES[SUMMARY_HEADING_SIZES.length - 1]!;
}

function drawSummaryOverlay(ctx: CanvasRenderingContext2D, prepared: PreparedTour, fonts: LoadedFonts, localMs: number): Rect | null {
  const panelIn = easeCubic(Math.min(Math.max((localMs - 200) / 500, 0), 1));
  if (panelIn <= 0) return null;
  const entries = prepared.startHere.slice(0, 3);
  const panelX = SUMMARY_LEFT;
  const panelW = SUMMARY_WIDTH;
  const panelY = 150;
  const panelH = 260 + entries.length * 170;
  const headingSize = fitHeadingSize((size) => {
    ctx.font = `600 ${size}px ${fonts.sans}`;
    return ctx.measureText(SUMMARY_HEADING).width;
  }, panelW - 80);

  ctx.save();
  ctx.globalAlpha = panelIn;
  fillRoundRect(ctx, panelX, panelY, panelW, panelH, 20, "rgba(15, 21, 29, 0.94)");
  strokeRoundRect(ctx, panelX, panelY, panelW, panelH, 20, "#2e3744");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = COLORS.text;
  ctx.font = `600 ${headingSize}px ${fonts.sans}`;
  ctx.fillText(SUMMARY_HEADING, panelX + panelW / 2, panelY + 92);

  entries.forEach((entry, index) => {
    const t = easeCubic(Math.min(Math.max((localMs - 200 - index * 150) / 500, 0), 1));
    if (t <= 0) return;
    const rowY = panelY + 200 + index * 170;
    ctx.save();
    ctx.globalAlpha = panelIn * t;
    ctx.font = `400 56px ${fonts.mono}`;
    ctx.fillStyle = COLORS.text;
    ctx.fillText(truncateToWidth(ctx, entry.file, panelW - 96), panelX + panelW / 2, rowY);
    ctx.font = `400 44px ${fonts.body}`;
    ctx.fillStyle = COLORS.secondary;
    ctx.fillText(truncateToWidth(ctx, entry.why, panelW - 96), panelX + panelW / 2, rowY + 70);
    ctx.restore();
  });

  const footerT = Math.min(Math.max((localMs - 2200) / 500, 0), 1);
  if (footerT > 0) {
    ctx.globalAlpha = footerT;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `400 40px ${fonts.body}`;
    ctx.fillStyle = COLORS.secondary;
    ctx.fillText("Made with RepoTour, routed by Fireworks Nexus", FRAME_WIDTH / 2, 1030);
  }
  ctx.restore();
  return { x: panelX, y: panelY, width: panelW, height: panelH };
}

export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  prepared: PreparedTour,
  fonts: LoadedFonts,
  tMs: number,
  scene: Scene,
  localMs: number,
  stepIndex: number,
  objectPoint: { x: number; y: number },
  progress: number,
): Rect[] {
  ctx.clearRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
  const masks: Rect[] = [];

  if (scene.kind === "title") {
    drawTitleOverlay(ctx, prepared, fonts, localMs, scene.durationMs);
  } else if (scene.kind === "story") {
    drawStoryOverlay(ctx, prepared, fonts, localMs);
  } else if (scene.kind === "big-picture") {
    const slots = sceneSlots(prepared, scene);
    const current = slotAt(slots, tMs);
    const parts = slots.filter((slot) => slot.key.startsWith("part-"));
    if (current && current.slot.key.startsWith("part-")) {
      const part = prepared.parts[parts.indexOf(current.slot)];
      if (part) {
        const alpha = Math.min(Math.max((localMs - (current.slot.startMs - scene.startMs)) / 200, 0), 1);
        drawCaptionBand(ctx, captionAtDepth(part.caption, prepared.depth), fonts, alpha);
      }
    } else if (current && current.slot.key === "picture-hold") {
      const alpha = Math.min(Math.max((localMs - (current.slot.startMs - scene.startMs)) / 200, 0), 1);
      drawCaptionBand(ctx, captionAtDepth(prepared.tagline, prepared.depth), fonts, alpha);
    }
  } else if (scene.kind === "main-flow") {
    const stops = prepared.flow?.stops ?? [];
    const slots = sceneSlots(prepared, scene).filter((slot) => slot.key.startsWith("flow-") && slot.key !== "flow-tail");
    const current = slotAt(slots, tMs);
    const stopIndex = current ? current.index : stops.length - 1;
    const stop = stops[Math.min(stopIndex, stops.length - 1)];
    if (stop) {
      const startLocal = current ? current.slot.startMs - scene.startMs : 0;
      drawCaptionBand(ctx, captionAtDepth(stop.caption, prepared.depth), fonts, Math.min(Math.max((localMs - startLocal) / 200, 0), 1));
    }
    const trail = drawFlowTrail(ctx, flowTrailLabels(prepared.parts, stops), stopIndex, fonts, Math.min(localMs / 300, 1));
    if (trail) masks.push(trail);
  } else if (scene.kind === "steps") {
    const step = prepared.steps[stepIndex];
    if (step) {
      const panelRect = drawStepCodePanel(ctx, prepared, fonts, stepIndex, localMs, scene.durationMs, objectPoint);
      if (panelRect) masks.push(panelRect);
      const captionIn = Math.min(Math.max((localMs - 200) / 400, 0), 1);
      drawCaptionBand(ctx, captionAtDepth(step.caption, prepared.depth), fonts, captionIn);
    }
  } else {
    const panelRect = drawSummaryOverlay(ctx, prepared, fonts, localMs);
    if (panelRect) masks.push(panelRect);
  }

  drawWordmark(ctx, fonts);
  drawProgress(ctx, progress);

  const fadeIn = Math.min(tMs / 300, 1);
  const fadeOut = Math.min((prepared.timeline.totalMs - tMs) / 300, 1);
  const veil = (1 - Math.min(fadeIn, fadeOut)) * 0.35;
  if (veil > 0) {
    ctx.save();
    ctx.globalAlpha = veil;
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
    ctx.restore();
  }
  return masks;
}
