import { FRAME_HEIGHT, FRAME_WIDTH } from "@/features/video/layout";
import { kindIconPath, kindLook } from "@/features/simpleworld/kinds";
import type { KindFigure } from "@/features/simpleworld/kinds";
import { providerLabel, viaLabel } from "@/features/nexus/provider";
import type { SimpleSceneRecord } from "@/contracts";

export const SAFE = { x: FRAME_WIDTH * 0.05, y: FRAME_HEIGHT * 0.05, w: FRAME_WIDTH * 0.9, h: FRAME_HEIGHT * 0.9 };
export const BAND_TOP = 690;
export const BAND_BG = "#11151b";
export const BAND_TEXT = "#e8ecf1";
export const BAND_MUTED = "#a2adba";
export const CARD_BG = "#0a0c10";
export const CARD_TEXT = "#e8ecf1";
export const CARD_ACCENT = "#5eead4";
export const CAPTION_PX = 72;
export const CAPTION_LINE_H = Math.round(CAPTION_PX * 1.25);
export const COUNTER_PX = 36;
export const COUNTER_H = Math.round(COUNTER_PX * 1.6);
export const NAME_PX = 44;
export const KIND_PX = 34;
export const BADGE_PX = 96;
export const BADGE_ICON_PX = 60;
export const PILL_PX = 34;
export const CAPTION_MAX_W = 1600;
export const CAPTION_MAX_LINES = 3;
export const NAME_GAP = 12;
export const CROWDED_GAP_PX = 520;
export const BALL_TEXT = "#c05a28";
export const MUTED_TEXT = "#8b8578";
export const DARK_TEXT = "#1f2937";

const NAME_PAD_X = 28;
const NAME_PAD_Y = 16;

export type Box = { x: number; y: number; w: number; h: number };

export type Measure = (text: string, font: string) => number;

export type BandLayout = {
  counter: Box;
  captionLines: string[];
  caption: Box;
};

export type NamePlacement = {
  id: string;
  box: Box;
  active: boolean;
  visible: boolean;
};

export type BadgePlacement = { id: string; cx: number; cy: number; box: Box; visible: boolean };

export function wrapCaption(measure: Measure, text: string): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (current && measure(next, `500 ${CAPTION_PX}px sans`) > CAPTION_MAX_W) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  if (lines.length <= CAPTION_MAX_LINES) return lines;
  const kept = lines.slice(0, CAPTION_MAX_LINES);
  const last = kept[CAPTION_MAX_LINES - 1]!;
  kept[CAPTION_MAX_LINES - 1] = `${last.slice(0, Math.max(0, last.length - 3))}...`;
  return kept;
}

export function bandLayout(measure: Measure, say: string): BandLayout {
  const captionLines = wrapCaption(measure, say);
  const captionH = captionLines.length * CAPTION_LINE_H;
  const width = Math.min(CAPTION_MAX_W, SAFE.w);
  const caption: Box = {
    x: FRAME_WIDTH / 2 - width / 2,
    y: FRAME_HEIGHT - SAFE.y - captionH,
    w: width,
    h: captionH,
  };
  const counter: Box = {
    x: FRAME_WIDTH / 2 - width / 2,
    y: caption.y - COUNTER_H,
    w: width,
    h: COUNTER_H,
  };
  return { counter, captionLines, caption };
}

export function kindWordFor(name: string, kind: string): string | null {
  const look = kindLook(kind);
  return kind === "person" && name === "You" ? null : look.word;
}

export function nameBox(measure: Measure, name: string, kindWord: string | null, x: number, y: number, active: boolean, font: string): Box {
  const nameW = measure(name, `600 ${NAME_PX}px ${font}`);
  const kindW = kindWord ? measure(kindWord, `400 ${KIND_PX}px ${font}`) : 0;
  const w = Math.max(nameW, kindW) + (active ? NAME_PAD_X * 2 : 0);
  const h = NAME_PX + (kindWord ? KIND_PX + NAME_GAP : 0) + NAME_PAD_Y * (active ? 2 : 1);
  return { x: x - w / 2, y, w, h };
}

export function placeNames(
  measure: Measure,
  stations: Array<{ id: string; name: string; kind: string }>,
  labels: Array<{ id: string; x: number; y: number }>,
  activeId: string,
  font: string,
  floorBottom: number = BAND_TOP,
): NamePlacement[] {
  const sorted = labels.map((label) => label.x).sort((a, b) => a - b);
  const crowded = sorted.some((x, index) => index > 0 && x - sorted[index - 1]! < CROWDED_GAP_PX);
  const out: NamePlacement[] = [];
  for (const label of labels) {
    const station = stations.find((entry) => entry.id === label.id);
    if (!station) continue;
    const active = station.id === activeId;
    const kindWord = kindWordFor(station.name, station.kind);
    const raw = nameBox(measure, station.name, kindWord, label.x, label.y, active, font);
    const x = Math.min(Math.max(raw.x, SAFE.x), SAFE.x + SAFE.w - raw.w);
    const y = Math.min(Math.max(raw.y, SAFE.y), floorBottom - raw.h);
    const offscreen = label.x < 0 || label.x > FRAME_WIDTH;
    out.push({ id: station.id, box: { ...raw, x, y }, active, visible: !offscreen && (active || !crowded) });
  }
  return out;
}

export function placeBadges(labels: Array<{ id: string; x: number; y: number }>, floorBottom: number = BAND_TOP): BadgePlacement[] {
  const half = BADGE_PX / 2;
  return labels.map((label) => {
    const visible = label.x >= SAFE.x && label.x <= SAFE.x + SAFE.w;
    const cx = Math.min(Math.max(label.x, SAFE.x + half), SAFE.x + SAFE.w - half);
    const cy = Math.min(Math.max(label.y, SAFE.y + half), floorBottom - half);
    return { id: label.id, cx, cy, box: { x: cx - half, y: cy - half, w: BADGE_PX, h: BADGE_PX }, visible };
  });
}

export function pillBox(measure: Measure, text: string, cx: number, cy: number, font: string, floorBottom: number = BAND_TOP): Box {
  const w = measure(text, `500 ${PILL_PX}px ${font}`) + PILL_PX;
  const h = Math.round(PILL_PX * 1.7);
  const x = Math.min(Math.max(cx - w / 2, SAFE.x), SAFE.x + SAFE.w - w);
  const y = Math.min(Math.max(cy - h / 2, SAFE.y), floorBottom - h);
  return { x, y, w, h };
}

export function followLine(record: Pick<SimpleSceneRecord, "scene">): string {
  const ball = record.scene.ball.trim();
  if (/\brequest\b/i.test(ball)) return "Follow one request, step by step";
  return `Follow ${ball}, step by step`;
}

export function creditLine(record: Pick<SimpleSceneRecord, "model" | "provider">): string {
  const label = record.provider
    ? providerLabel({ model: record.model, provider: record.provider })
    : viaLabel({ model: record.model, provider: "Nexus Auto" });
  return `Picture written by ${label}`;
}

export function insideSafe(box: Box): boolean {
  return box.x >= SAFE.x - 0.5 && box.y >= SAFE.y - 0.5 && box.x + box.w <= SAFE.x + SAFE.w + 0.5 && box.y + box.h <= SAFE.y + SAFE.h + 0.5;
}

export function aboveBand(box: Box, floorBottom: number = BAND_TOP): boolean {
  return box.y + box.h <= floorBottom + 0.5;
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function ctxMeasure(ctx: CanvasRenderingContext2D): Measure {
  return (text, font) => {
    ctx.font = font;
    return ctx.measureText(text).width;
  };
}

export function drawBand(ctx: CanvasRenderingContext2D, layout: BandLayout, stepIndex: number, totalSteps: number, font: string, mono: string): void {
  ctx.fillStyle = BAND_BG;
  ctx.fillRect(0, BAND_TOP, FRAME_WIDTH, FRAME_HEIGHT - BAND_TOP);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `400 ${COUNTER_PX}px ${mono}`;
  ctx.fillStyle = BAND_MUTED;
  ctx.fillText(`Step ${stepIndex + 1} of ${totalSteps}`, FRAME_WIDTH / 2, layout.counter.y + layout.counter.h / 2);
  ctx.font = `500 ${CAPTION_PX}px ${font}`;
  ctx.fillStyle = BAND_TEXT;
  layout.captionLines.forEach((line, index) => {
    ctx.fillText(line, FRAME_WIDTH / 2, layout.caption.y + CAPTION_LINE_H * (index + 0.5));
  });
}

export function drawName(ctx: CanvasRenderingContext2D, box: Box, name: string, kindWord: string | null, kindColor: string, active: boolean, font: string): void {
  if (active) {
    ctx.fillStyle = "#ffffff";
    roundedRect(ctx, box.x, box.y, box.w, box.h, 24);
    ctx.fill();
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const cx = box.x + box.w / 2;
  let y = box.y + NAME_PAD_Y;
  ctx.font = `600 ${NAME_PX}px ${font}`;
  ctx.fillStyle = active ? DARK_TEXT : MUTED_TEXT;
  ctx.fillText(name, cx, y);
  y += NAME_PX;
  if (kindWord) {
    ctx.font = `400 ${KIND_PX}px ${font}`;
    ctx.fillStyle = active ? kindColor : MUTED_TEXT;
    ctx.fillText(kindWord, cx, y + NAME_GAP);
  }
}

export function drawBadge(ctx: CanvasRenderingContext2D, cx: number, cy: number, figure: KindFigure, color: string, active: boolean): void {
  const half = BADGE_PX / 2;
  ctx.save();
  ctx.fillStyle = "#ffffff";
  roundedRect(ctx, cx - half, cy - half, BADGE_PX, BADGE_PX, half);
  ctx.fill();
  ctx.translate(cx - BADGE_ICON_PX / 2, cy - BADGE_ICON_PX / 2);
  ctx.scale(BADGE_ICON_PX / 16, BADGE_ICON_PX / 16);
  ctx.strokeStyle = active ? color : MUTED_TEXT;
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const d of kindIconPath(figure)) {
    ctx.stroke(new Path2D(d));
  }
  ctx.restore();
}

export function drawBallPill(ctx: CanvasRenderingContext2D, box: Box, text: string, font: string): void {
  ctx.fillStyle = "#ffffff";
  roundedRect(ctx, box.x, box.y, box.w, box.h, box.h / 2);
  ctx.fill();
  ctx.font = `500 ${PILL_PX}px ${font}`;
  ctx.fillStyle = BALL_TEXT;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, box.x + box.w / 2, box.y + box.h / 2 + 1);
}

export type CardLine = { text: string; px: number; color: string; weight?: number; mono?: boolean };

export function drawCard(ctx: CanvasRenderingContext2D, lines: CardLine[], font: string, mono: string): void {
  ctx.fillStyle = CARD_BG;
  ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const gap = 48;
  const lineH = (px: number) => Math.round(px * 1.35);
  const total = lines.reduce((sum, line) => sum + lineH(line.px), 0) + Math.max(0, lines.length - 1) * gap;
  let y = FRAME_HEIGHT / 2 - total / 2;
  for (const line of lines) {
    ctx.font = `${line.weight ?? 500} ${line.px}px ${line.mono ? mono : font}`;
    ctx.fillStyle = line.color;
    ctx.fillText(line.text, FRAME_WIDTH / 2, y + lineH(line.px) / 2);
    y += lineH(line.px) + gap;
  }
}
