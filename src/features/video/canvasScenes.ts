import type { VideoIcon } from "@/contracts";
import { COLORS, drawCaption, fillRoundRect, strokeRoundRect, truncateToWidth } from "./canvasDraw";
import { drawActorIcon, drawIcon } from "./icons";
import type { LoadedFonts } from "./fonts";
import {
  ARROW_MS,
  FRAME_WIDTH,
  GRID_BOTTOM,
  PART_APPEAR_MS,
  MARGIN,
  arrowsFor,
  pillPosition,
  summaryLayout,
  wrapLabel,
  type Arrow,
  type Box,
  type CardBox,
  type Slot,
} from "./layout";
import type { PreparedTour } from "./prepare";
import { captionAtDepth } from "./prepare";

const ZOOM_MS = 700;
const SWEEP_MS = 800;
const APPEAR_MS = 600;
const CARD_FADE_MS = 400;

function sceneSlots(prepared: PreparedTour, kind: string): Slot[] {
  const scene = prepared.timeline.scenes.find((entry) => entry.kind === kind);
  if (!scene) return [];
  const end = scene.startMs + scene.durationMs;
  return prepared.timeline.slots.filter((slot) => slot.startMs >= scene.startMs && slot.startMs < end);
}

function slotAt(slots: Slot[], globalMs: number): { slot: Slot; index: number } | null {
  for (let index = 0; index < slots.length; index += 1) {
    const slot = slots[index];
    if (!slot) continue;
    if (globalMs >= slot.startMs && globalMs < slot.startMs + slot.durationMs) return { slot, index };
  }
  const last = slots[slots.length - 1];
  return last ? { slot: last, index: slots.length - 1 } : null;
}
const FLOW_EASE = (t: number): number => {
  const x = Math.min(Math.max(t, 0), 1);
  return 1 - Math.pow(1 - x, 4);
};
const TITLE_FADE_MS = 400;
const ARROW_WIDTH = 5;
const ARROW_HEAD = 20;

export function drawTitleScene(
  ctx: CanvasRenderingContext2D,
  prepared: PreparedTour,
  fonts: LoadedFonts,
  localMs: number,
  durationMs: number,
): void {
  const intro = Math.min(localMs / 900, 1);
  const rise = (1 - intro) * 24;
  const fadeOut = 1 - Math.max(0, (localMs - (durationMs - TITLE_FADE_MS)) / TITLE_FADE_MS);
  const alpha = intro * fadeOut;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = COLORS.text;
  ctx.font = `600 112px ${fonts.sans}`;
  const title = `${prepared.owner}/${prepared.repo}`;
  const titleY = 400;
  ctx.fillText(ctx.measureText(title).width > 1700 ? prepared.repo : title, FRAME_WIDTH / 2, titleY + rise);

  ctx.fillStyle = COLORS.secondary;
  ctx.font = `400 56px ${fonts.body}`;
  const caption = captionAtDepth(prepared.tagline, prepared.depth);
  const lines = wrapLabel(caption, 1400, (text, size) => {
    ctx.font = `400 ${size}px ${fonts.body}`;
    return ctx.measureText(text).width;
  }, [56]).lines.slice(0, 2);
  const taglineTop = titleY + 56 + 64;
  lines.forEach((line, index) => ctx.fillText(line, FRAME_WIDTH / 2, taglineTop + 28 + index * 68 + rise));

  const chipText = `${prepared.fileCount} files`;
  ctx.font = `400 40px ${fonts.mono}`;
  const chipWidth = ctx.measureText(chipText).width + 48;
  const chipY = taglineTop + lines.length * 68 + 36 + rise;
  fillRoundRect(ctx, FRAME_WIDTH / 2 - chipWidth / 2, chipY, chipWidth, 64, 12, COLORS.overlay);
  strokeRoundRect(ctx, FRAME_WIDTH / 2 - chipWidth / 2, chipY, chipWidth, 64, 12, COLORS.hairline);
  ctx.fillStyle = COLORS.accent;
  ctx.fillText(chipText, FRAME_WIDTH / 2, chipY + 34);

  ctx.restore();
}

type CardState = { alpha: number; active: boolean; dim: number };

function labelLines(ctx: CanvasRenderingContext2D, label: string, box: CardBox, fonts: LoadedFonts): { size: number; lines: string[] } {
  return wrapLabel(label, box.width - 48, (text, size) => {
    ctx.font = `600 ${size}px ${fonts.sans}`;
    return ctx.measureText(text).width;
  });
}

export function drawCards(
  ctx: CanvasRenderingContext2D,
  prepared: PreparedTour,
  fonts: LoadedFonts,
  states: CardState[],
): void {
  prepared.parts.forEach((part, index) => {
    const box = prepared.grid[index];
    const state = states[index];
    if (!box || !state || state.alpha <= 0) return;

    const scale = 0.92 + 0.08 * state.alpha;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cy);

    ctx.globalAlpha = state.alpha * state.dim;
    fillRoundRect(ctx, box.x, box.y, box.width, box.height, 20, COLORS.panel);
    strokeRoundRect(ctx, box.x, box.y, box.width, box.height, 20, state.active ? COLORS.accent : COLORS.hairline, state.active ? 4 : 1);

    const iconSize = 120;
    const iconY = box.y + Math.max(box.height * 0.34, iconSize / 2 + 32);
    drawIcon(ctx, part.icon as VideoIcon, cx, iconY, 1, COLORS.accent, iconSize, 6);

    const layout = labelLines(ctx, part.label, box, fonts);
    ctx.fillStyle = COLORS.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 ${layout.size}px ${fonts.sans}`;
    const labelBottom = box.y + box.height - 48;
    const lineHeight = Math.round(layout.size * 1.25);
    const firstLineY = labelBottom - (layout.lines.length - 1) * lineHeight - layout.size / 2;
    layout.lines.forEach((line, lineIndex) => {
      ctx.fillText(line, cx, firstLineY + lineIndex * lineHeight);
    });
    ctx.restore();
  });
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  arrow: Arrow,
  progress: number,
  alpha: number,
  color: string,
): void {
  const dx = arrow.x2 - arrow.x1;
  const dy = arrow.y2 - arrow.y1;
  const span = Math.hypot(dx, dy);
  if (span < 1 || progress <= 0 || alpha <= 0) return;
  const ux = dx / span;
  const uy = dy / span;
  const gap = 8;
  const sx = arrow.x1 + ux * gap;
  const sy = arrow.y1 + uy * gap;
  const ex = arrow.x2 - ux * gap;
  const ey = arrow.y2 - uy * gap;
  const length = Math.hypot(ex - sx, ey - sy);
  const drawn = Math.min(progress, 1) * length;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = ARROW_WIDTH;
  ctx.lineCap = "round";
  ctx.setLineDash([length]);
  ctx.lineDashOffset = -(length - drawn);
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  ctx.setLineDash([]);

  if (progress >= 1) {
    const back = ex - ux * ARROW_HEAD;
    const backY = ey - uy * ARROW_HEAD;
    const half = ARROW_HEAD * 0.55;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(back - uy * half, backY + ux * half);
    ctx.lineTo(back + uy * half, backY - ux * half);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

const STORY = {
  actorX: 380,
  actorY: 430,
  iconSize: 200,
  labelY: 590,
  boxX: 1200,
  boxY: 330,
  boxWidth: 560,
  boxHeight: 320,
  boxIconX: 1480,
  boxIconY: 420,
  boxNameY: 565,
  arrowLeft: 560,
  arrowRight: 1180,
  inputY: 420,
  outputY: 560,
  labelGap: 64,
};

function storyArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  progress: number,
  alpha: number,
): void {
  const span = Math.hypot(x2 - x1, y2 - y1);
  if (span < 1 || progress <= 0 || alpha <= 0) return;
  const ux = (x2 - x1) / span;
  const uy = (y2 - y1) / span;
  const gap = 10;
  const sx = x1 + ux * gap;
  const sy = y1 + uy * gap;
  const ex = x2 - ux * gap;
  const ey = y2 - uy * gap;
  const length = Math.hypot(ex - sx, ey - sy);
  const drawn = Math.min(progress, 1) * length;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = COLORS.tertiary;
  ctx.fillStyle = COLORS.tertiary;
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.setLineDash([length]);
  ctx.lineDashOffset = -(length - drawn);
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  ctx.setLineDash([]);
  if (progress >= 1) {
    const back = ex - ux * 24;
    const backY = ey - uy * 24;
    const half = 24 * 0.55;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(back - uy * half, backY + ux * half);
    ctx.lineTo(back + uy * half, backY - ux * half);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawStoryScene(
  ctx: CanvasRenderingContext2D,
  prepared: PreparedTour,
  fonts: LoadedFonts,
  localMs: number,
  durationMs: number,
): void {
  const story = prepared.story;
  const intro = Math.min(localMs / 600, 1);
  const boxIn = Math.min(Math.max((localMs - 500) / 500, 0), 1);
  const forward = Math.min(Math.max((localMs - 1100) / 700, 0), 1);
  const dotForward = Math.min(Math.max((localMs - 1900) / 900, 0), 1);
  const backward = Math.min(Math.max((localMs - 2900) / 700, 0), 1);
  const dotBackward = Math.min(Math.max((localMs - 3700) / 900, 0), 1);

  ctx.save();
  ctx.globalAlpha = intro;
  drawActorIcon(ctx, story.actorIcon, STORY.actorX, STORY.actorY, intro, COLORS.accent, STORY.iconSize, 6);
  ctx.fillStyle = COLORS.text;
  ctx.font = `600 56px ${fonts.sans}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(truncateToWidth(ctx, story.actor, 520), STORY.actorX, STORY.labelY);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = boxIn;
  fillRoundRect(ctx, STORY.boxX, STORY.boxY, STORY.boxWidth, STORY.boxHeight, 20, COLORS.panel);
  strokeRoundRect(ctx, STORY.boxX, STORY.boxY, STORY.boxWidth, STORY.boxHeight, 20, COLORS.hairline);
  drawIcon(ctx, "box", STORY.boxIconX, STORY.boxIconY, boxIn, COLORS.accent, 120, 6);
  ctx.fillStyle = COLORS.text;
  ctx.font = `600 56px ${fonts.sans}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(truncateToWidth(ctx, prepared.repo, STORY.boxWidth - 48), STORY.boxIconX, STORY.boxNameY);
  ctx.restore();

  storyArrow(ctx, STORY.arrowLeft, STORY.inputY, STORY.arrowRight, STORY.inputY, forward, 1);
  storyArrow(ctx, STORY.arrowRight, STORY.outputY, STORY.arrowLeft, STORY.outputY, backward, 1);

  const labelAlpha = (t: number) => Math.min(Math.max(t, 0), 1);
  ctx.save();
  ctx.globalAlpha = labelAlpha((localMs - 1100) / 400);
  ctx.fillStyle = COLORS.text;
  ctx.font = `400 52px ${fonts.body}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(truncateToWidth(ctx, story.input, 600), (STORY.arrowLeft + STORY.arrowRight) / 2, STORY.inputY - STORY.labelGap);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = labelAlpha((localMs - 2900) / 400);
  ctx.fillStyle = COLORS.text;
  ctx.font = `400 52px ${fonts.body}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(truncateToWidth(ctx, story.output, 600), (STORY.arrowLeft + STORY.arrowRight) / 2, STORY.outputY + STORY.labelGap);
  ctx.restore();

  const eased = (t: number) => 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3);
  const dotSpan = STORY.arrowRight - STORY.arrowLeft;
  if (localMs >= 1900 && localMs < 2900) {
    const x = STORY.arrowLeft + dotSpan * eased(dotForward);
    ctx.save();
    ctx.fillStyle = COLORS.accent;
    ctx.beginPath();
    ctx.arc(x, STORY.inputY, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (localMs >= 3700) {
    const x = STORY.arrowRight - dotSpan * eased(dotBackward);
    ctx.save();
    ctx.fillStyle = COLORS.accent;
    ctx.beginPath();
    ctx.arc(x, STORY.outputY, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const caption = captionAtDepth(story.caption, prepared.depth);
  drawCaption(ctx, caption, fonts, Math.min(Math.max(localMs / 400, 0), 1));
  void durationMs;
}

export function drawBigPictureScene(
  ctx: CanvasRenderingContext2D,
  prepared: PreparedTour,
  fonts: LoadedFonts,
  localMs: number,
  durationMs: number,
  globalMs: number,
): void {
  const slots = sceneSlots(prepared, "big-picture");
  const sceneStart = prepared.timeline.scenes.find((entry) => entry.kind === "big-picture")?.startMs ?? 0;
  const partSlots = slots.filter((slot) => slot.key.startsWith("part-"));
  const states = prepared.parts.map((_, index) => {
    const slot = partSlots[index];
    const startLocal = slot ? slot.startMs - sceneStart : index * PART_APPEAR_MS;
    return {
      alpha: Math.min(Math.max((localMs - startLocal) / CARD_FADE_MS, 0), 1),
      active: false,
      dim: 1,
    };
  });

  const arrows = arrowsFor(prepared.grid);
  arrows.forEach((arrow) => {
    const next = partSlots[arrow.to];
    const startLocal = next ? next.startMs - sceneStart : (arrow.to + 1) * PART_APPEAR_MS;
    const t = Math.min(Math.max((localMs - startLocal) / ARROW_MS, 0), 1);
    drawArrow(ctx, arrow, t, 1, COLORS.tertiary);
  });

  drawCards(ctx, prepared, fonts, states);

  const current = slotAt(slots, globalMs);
  if (current && current.slot.key.startsWith("part-")) {
    const startLocal = current.slot.startMs - sceneStart;
    const alpha = Math.min(Math.max((localMs - startLocal) / 200, 0), 1);
    const part = prepared.parts[current.index];
    if (part) drawCaption(ctx, captionAtDepth(part.caption, prepared.depth), fonts, alpha);
  } else if (current && current.slot.key === "picture-hold" && !prepared.timeline.slots.some((slot) => slot.spoken)) {
    const startLocal = current.slot.startMs - sceneStart;
    const alpha = Math.min(Math.max((localMs - startLocal) / 200, 0), 1);
    drawCaption(ctx, captionAtDepth(prepared.tagline, prepared.depth), fonts, alpha);
  }
}

export function drawMainFlowScene(
  ctx: CanvasRenderingContext2D,
  prepared: PreparedTour,
  fonts: LoadedFonts,
  localMs: number,
  globalMs: number,
): void {
  const stops = prepared.flow?.stops ?? [];
  if (stops.length === 0) return;
  const slots = sceneSlots(prepared, "main-flow");
  const flowSlots = slots.filter((slot) => slot.key.startsWith("flow-") && slot.key !== "flow-tail");

  let current = stops.length - 1;
  let travel = 1;
  const active = slotAt(slots, globalMs);
  if (active && active.slot.key.startsWith("flow-") && active.slot.key !== "flow-tail") {
    current = Math.min(active.index, stops.length - 1);
    travel = Math.min(Math.max((globalMs - active.slot.startMs) / Math.max(active.slot.durationMs, 1), 0), 1);
  } else if (flowSlots.length === 0) {
    const position = localMs / 2800;
    current = Math.min(Math.floor(position), stops.length - 1);
    travel = Math.min(position - current, 1);
  }

  const stopIndexes = stops
    .map((stop) => prepared.parts.findIndex((part) => part.moduleId === stop.moduleId))
    .filter((index) => index >= 0);

  const states = prepared.parts.map((_, index) => {
    const reached = stopIndexes.indexOf(index);
    const on = reached >= 0 && reached <= current;
    return { alpha: 1, active: on, dim: on ? 1 : 0.4 };
  });

  const arrows = arrowsFor(prepared.grid);
  const travelling = current < stops.length - 1 ? stopIndexes[current] : -1;
  const nextIndex = current < stops.length - 1 ? stopIndexes[current + 1] : -1;
  const activeArrowIndex = arrows.findIndex((arrow) => arrow.from === travelling && arrow.to === nextIndex);

  arrows.forEach((arrow, index) => {
    const on = index === activeArrowIndex;
    drawArrow(ctx, arrow, 1, 1, on ? COLORS.accent : COLORS.tertiary);
  });

  drawCards(ctx, prepared, fonts, states);

  const fromBox = prepared.grid[stopIndexes[current] ?? 0];
  const nextBox = prepared.grid[stopIndexes[current + 1] ?? -1];
  let dot = fromBox ? { x: fromBox.x + fromBox.width / 2, y: fromBox.y + fromBox.height / 2 } : null;
  if (fromBox && nextBox && activeArrowIndex >= 0) {
    const eased = FLOW_EASE(travel);
    const start = { x: fromBox.x + fromBox.width / 2, y: fromBox.y + fromBox.height / 2 };
    const end = { x: nextBox.x + nextBox.width / 2, y: nextBox.y + nextBox.height / 2 };
    dot = {
      x: start.x + (end.x - start.x) * eased,
      y: start.y + (end.y - start.y) * eased,
    };
  }
  if (dot) {
    const subject = prepared.flow?.subject ?? "";
    ctx.save();
    ctx.fillStyle = COLORS.accent;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = `600 40px ${fonts.sans}`;
    const label = truncateToWidth(ctx, subject, 500);
    const width = ctx.measureText(label).width + 56;
    const pill = pillPosition(dot, width, 60, prepared.grid);
    fillRoundRect(ctx, pill.x, pill.y, width, 60, 30, COLORS.overlay);
    strokeRoundRect(ctx, pill.x, pill.y, width, 60, 30, COLORS.hairline);
    ctx.fillStyle = COLORS.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, pill.x + width / 2, pill.y + 31);
    ctx.restore();
  }

  const stop = stops[current];
  if (stop) {
    const stopSlot = flowSlots[current] ?? flowSlots[flowSlots.length - 1];
    const startLocal = stopSlot ? stopSlot.startMs - (slots[0]?.startMs ?? 0) : 0;
    drawCaption(ctx, captionAtDepth(stop.caption, prepared.depth), fonts, Math.min(Math.max((localMs - startLocal) / 200, 0), 1));
  }
  void globalMs;
}

const CODE_PANEL = { x: 200, width: FRAME_WIDTH - 400 };
const GUTTER = 120;
const CODE_FONT_MAX = 56;
const CODE_FONT_MIN = 40;
const CODE_PANEL_PAD = 48;
const CODE_PANEL_PAD_HALF = 24;
const CODE_TITLE_BOTTOM = 340;
const CODE_BAND_TOP = GRID_BOTTOM;
const CALLOUT_HEIGHT = 76;
const CALLOUT_PAD_X = 32;
const CALLOUT_GAP = 28;

export function codePanelHeight(lineCount: number, fontSize: number): number {
  const rowHeight = Math.round(fontSize * 1.15);
  return CODE_PANEL_PAD + lineCount * rowHeight;
}

function drawCodePanel(
  ctx: CanvasRenderingContext2D,
  prepared: PreparedTour,
  fonts: LoadedFonts,
  stepIndex: number,
  localMs: number,
): void {
  const step = prepared.steps[stepIndex];
  if (!step) return;
  const part = prepared.parts.find((entry) => entry.moduleId === step.moduleId);
  const headerX = MARGIN;
  const headerWidth = FRAME_WIDTH - MARGIN * 2;
  const zoomT = Math.min(Math.max(localMs / ZOOM_MS, 0), 1);
  const eased = FLOW_EASE(zoomT);

  ctx.save();
  ctx.globalAlpha = eased;
  ctx.textBaseline = "middle";
  if (part) {
    drawIcon(ctx, part.icon as VideoIcon, headerX + 32, 190, 1, COLORS.accent, 64, 5);
    ctx.font = `600 48px ${fonts.sans}`;
    ctx.fillStyle = COLORS.text;
    ctx.textAlign = "left";
    ctx.fillText(truncateToWidth(ctx, part.label, 800), headerX + 84, 192);
  }
  ctx.font = `400 32px ${fonts.mono}`;
  ctx.fillStyle = COLORS.secondary;
  ctx.textAlign = "right";
  ctx.fillText(truncateToWidth(ctx, step.file, 760), headerX + headerWidth, 192);

  ctx.font = `600 64px ${fonts.sans}`;
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = "left";
  ctx.fillText(truncateToWidth(ctx, step.title, headerWidth), headerX, 300);
  ctx.restore();

  if (!step.code) {
    drawCaption(ctx, captionAtDepth(step.caption, prepared.depth), fonts, Math.min(Math.max((localMs - ZOOM_MS) / 300, 0), 1));
    return;
  }

  const panelT = Math.min(Math.max((localMs - ZOOM_MS) / APPEAR_MS, 0), 1);
  if (panelT <= 0) return;

  const lines = step.code.lines;
  const maxTextWidth = CODE_PANEL.width - GUTTER - 64;
  let fontSize = CODE_FONT_MAX;
  let longest = 0;
  ctx.font = `400 ${fontSize}px ${fonts.mono}`;
  for (const line of lines) {
    const text = line.tokens.map((token) => token.content).join("");
    longest = Math.max(longest, ctx.measureText(text).width);
  }
  if (longest > maxTextWidth) {
    fontSize = Math.max(CODE_FONT_MIN, Math.floor((CODE_FONT_MAX * maxTextWidth) / longest));
  }
  const rowHeight = Math.round(fontSize * 1.15);
  const panelHeight = codePanelHeight(lines.length, fontSize);
  const calloutSpace = step.callout ? CALLOUT_HEIGHT + CALLOUT_GAP : 0;
  const region = CODE_BAND_TOP - CODE_TITLE_BOTTOM - calloutSpace;
  const panelY = Math.round(CODE_TITLE_BOTTOM + Math.max((region - panelHeight) / 2, 0));

  ctx.save();
  ctx.globalAlpha = panelT;
  fillRoundRect(ctx, CODE_PANEL.x, panelY, CODE_PANEL.width, panelHeight, 16, COLORS.panel);
  strokeRoundRect(ctx, CODE_PANEL.x, panelY, CODE_PANEL.width, panelHeight, 16, COLORS.hairline);

  const sweepT = Math.min(Math.max((localMs - ZOOM_MS - APPEAR_MS) / SWEEP_MS, 0), 1);
  let focusEndX = CODE_PANEL.x + CODE_PANEL.width - 24;
  let focusRowY = panelY;

  lines.forEach((line, index) => {
    const rowY = panelY + CODE_PANEL_PAD_HALF + index * rowHeight;
    const dim = line.focus ? 1 : 0.45;
    if (line.focus) {
      focusRowY = rowY;
      focusEndX = CODE_PANEL.x + CODE_PANEL.width - 24;
    }

    if (line.focus && sweepT > 0) {
      ctx.save();
      ctx.globalAlpha = panelT * 0.14;
      ctx.fillStyle = COLORS.accent;
      const sweepWidth = (CODE_PANEL.width - 2) * sweepT;
      ctx.fillRect(CODE_PANEL.x + 1, rowY, sweepWidth, rowHeight - 2);
      ctx.restore();
    }

    ctx.font = `400 ${Math.round(fontSize * 0.75)}px ${fonts.mono}`;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillStyle = line.focus && sweepT >= 1 ? COLORS.accent : COLORS.tertiary;
    ctx.globalAlpha = panelT * dim;
    ctx.fillText(String(line.number), CODE_PANEL.x + GUTTER - 24, rowY + rowHeight / 2);

    if (line.focus && sweepT >= 1) {
      ctx.globalAlpha = panelT;
      ctx.fillStyle = COLORS.accent;
      ctx.fillRect(CODE_PANEL.x + 4, rowY, 6, rowHeight - 2);
    }

    ctx.globalAlpha = panelT * dim;
    ctx.textAlign = "left";
    let cursor = CODE_PANEL.x + GUTTER + 16;
    const limit = CODE_PANEL.x + CODE_PANEL.width - 24;
    for (const token of line.tokens) {
      if (cursor >= limit) break;
      const style = token.fontStyle ?? 0;
      const italic = style & 1 ? "italic " : "";
      const bold = style & 2 ? "600 " : "";
      ctx.font = `${italic}${bold}${fontSize}px ${fonts.mono}`;
      ctx.fillStyle = token.color ?? COLORS.text;
      const piece = cursor + ctx.measureText(token.content).width > limit
        ? truncateToWidth(ctx, token.content, limit - cursor)
        : token.content;
      ctx.fillText(piece, cursor, rowY + rowHeight / 2);
      cursor += ctx.measureText(piece).width;
    }
    if (line.focus) {
      focusEndX = Math.min(Math.max(cursor, CODE_PANEL.x + GUTTER + 40), CODE_PANEL.x + CODE_PANEL.width - 24);
    }
  });

  ctx.restore();

  if (step.callout) {
    const calloutT = Math.min(Math.max((localMs - ZOOM_MS - APPEAR_MS - SWEEP_MS) / 500, 0), 1);
    if (calloutT > 0) {
      ctx.save();
      ctx.font = `600 44px ${fonts.sans}`;
      const text = truncateToWidth(ctx, step.callout, 820);
      const width = ctx.measureText(text).width + CALLOUT_PAD_X * 2;
      const pillX = CODE_PANEL.x + CODE_PANEL.width - width;
      const pillY = Math.min(panelY + panelHeight + CALLOUT_GAP, CODE_BAND_TOP - CALLOUT_HEIGHT);
      const pillCenterY = pillY + CALLOUT_HEIGHT / 2;

      ctx.globalAlpha = calloutT;
      ctx.strokeStyle = COLORS.accent;
      ctx.fillStyle = COLORS.accent;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      const lineStartY = focusRowY + rowHeight;
      const targetX = Math.min(Math.max(focusEndX, pillX), pillX + width);
      const lineT = Math.min(Math.max(calloutT * 1.6, 0), 1);
      const corner = pillY - lineStartY;
      const leg = Math.abs(targetX - focusEndX);
      const drawn = lineT * (corner + leg);
      ctx.beginPath();
      ctx.moveTo(focusEndX, lineStartY);
      if (drawn <= corner) {
        ctx.lineTo(focusEndX, lineStartY + drawn);
      } else {
        ctx.lineTo(focusEndX, pillY);
        const step = Math.min(drawn - corner, leg);
        ctx.lineTo(focusEndX + Math.sign(targetX - focusEndX) * step, pillY);
      }
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(focusEndX, lineStartY, 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = Math.min(calloutT * 1.4, 1);
      fillRoundRect(ctx, pillX, pillY, width, CALLOUT_HEIGHT, 38, COLORS.overlay);
      strokeRoundRect(ctx, pillX, pillY, width, CALLOUT_HEIGHT, 38, COLORS.accent, 3);
      ctx.fillStyle = COLORS.text;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, pillX + width / 2, pillCenterY + 2);
      ctx.restore();
    }
  }

  drawCaption(ctx, captionAtDepth(step.caption, prepared.depth), fonts, Math.min(Math.max((localMs - ZOOM_MS) / 300, 0), 1));
}

export function drawStepScene(
  ctx: CanvasRenderingContext2D,
  prepared: PreparedTour,
  fonts: LoadedFonts,
  stepIndex: number,
  localMs: number,
): void {
  const step = prepared.steps[stepIndex];
  if (!step) return;
  const partIndex = prepared.parts.findIndex((part) => part.moduleId === step.moduleId);
  const box = prepared.grid[partIndex >= 0 ? partIndex : 0];

  const zoomT = Math.min(Math.max(localMs / ZOOM_MS, 0), 1);
  const eased = FLOW_EASE(zoomT);
  if (box && zoomT < 1) {
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const tx = MARGIN + 120;
    const ty = 190;
    ctx.save();
    ctx.globalAlpha = (1 - eased) * 0.6;
    ctx.translate(cx + (tx - cx) * eased, cy + (ty - cy) * eased);
    ctx.scale(1 - eased * 0.4, 1 - eased * 0.4);
    ctx.translate(-cx, -cy);
    fillRoundRect(ctx, box.x, box.y, box.width, box.height, 20, COLORS.panel);
    strokeRoundRect(ctx, box.x, box.y, box.width, box.height, 20, COLORS.hairline);
    ctx.restore();
  }

  drawCodePanel(ctx, prepared, fonts, stepIndex, localMs);
}

export function drawSummaryScene(
  ctx: CanvasRenderingContext2D,
  prepared: PreparedTour,
  fonts: LoadedFonts,
  localMs: number,
  globalMs: number,
): void {
  const layout = summaryLayout(prepared.startHere.length);

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.globalAlpha = Math.min(localMs / 400, 1);
  ctx.fillStyle = COLORS.text;
  ctx.font = `600 64px ${fonts.sans}`;
  ctx.fillText("Want to read the code? Start here", FRAME_WIDTH / 2, layout.titleY);
  ctx.restore();

  prepared.startHere.slice(0, 3).forEach((entry, index) => {
    const row = layout.rows[index];
    if (!row) return;
    const t = Math.min(Math.max((localMs - 600 - index * 800) / 400, 0), 1);
    if (t <= 0) return;
    ctx.save();
    ctx.globalAlpha = t;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `400 52px ${fonts.mono}`;
    ctx.fillStyle = COLORS.text;
    ctx.fillText(truncateToWidth(ctx, entry.file, 1500), FRAME_WIDTH / 2, row.pathY);
    ctx.font = `400 44px ${fonts.body}`;
    ctx.fillStyle = COLORS.secondary;
    ctx.fillText(truncateToWidth(ctx, entry.why, 1500), FRAME_WIDTH / 2, row.whyY);
    ctx.restore();
  });

  ctx.save();
  ctx.globalAlpha = Math.min(Math.max((localMs - 2200) / 500, 0), 1);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `400 40px ${fonts.body}`;
  ctx.fillStyle = COLORS.tertiary;
  ctx.fillText("Made with RepoTour, routed by Fireworks Nexus", FRAME_WIDTH / 2, layout.footerY);
  ctx.restore();
  void globalMs;
}
