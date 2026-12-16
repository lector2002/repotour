import { SAFE, type Rect } from "./layout";
import type { LabelRequest, LabelSide } from "./world";

export const LABEL_H = 76;
const LABEL_PAD = 52;
const LABEL_GAP = 18;
const LABEL_FONT_PX = 46;

// A label sits next to what it names (below a station, on the empty floor) and never leaves the safe area.
export function placeLabel(near: Rect, width: number, side: LabelSide = "above", height = LABEL_H): Rect {
  const w = Math.min(width, SAFE.w);
  let x = near.x + near.w / 2 - w / 2;
  const above = near.y - LABEL_GAP - height;
  const below = near.y + near.h + LABEL_GAP;
  let y = side === "below" ? below : above;
  if (side === "above" && y < SAFE.y) y = below;
  if (side === "below" && y + height > SAFE.y + SAFE.h) y = above;
  x = Math.min(Math.max(x, SAFE.x), SAFE.x + SAFE.w - w);
  y = Math.min(Math.max(y, SAFE.y), SAFE.y + SAFE.h - height);
  return { x, y, w, h: height };
}

export function labelWidth(ctx: CanvasRenderingContext2D, text: string, font: string): number {
  ctx.font = `700 ${LABEL_FONT_PX}px ${font}`;
  return ctx.measureText(text).width + LABEL_PAD;
}

export function drawLabel(ctx: CanvasRenderingContext2D, label: LabelRequest, font: string): Rect {
  const rect = placeLabel(label.near, labelWidth(ctx, label.text, font), label.side);
  const scale = 0.82 + 0.18 * label.pop;
  ctx.save();
  ctx.globalAlpha = label.alpha;
  ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
  ctx.scale(scale, scale);
  ctx.shadowColor = "rgba(30, 40, 55, 0.22)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.roundRect(-rect.w / 2, -rect.h / 2, rect.w, rect.h, rect.h / 2);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "#1f2733";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${LABEL_FONT_PX}px ${font}`;
  ctx.fillText(label.text, 0, 2, rect.w - LABEL_PAD);
  ctx.restore();
  return rect;
}

function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, font: string, maxWidth: number): number {
  let px = size;
  ctx.font = `${weight} ${px}px ${font}`;
  while (px > 18 && ctx.measureText(text).width > maxWidth) {
    px -= 2;
    ctx.font = `${weight} ${px}px ${font}`;
  }
  return px;
}

export function drawEndCard(ctx: CanvasRenderingContext2D, alpha: number, repo: string, credit: string, font: string): void {
  if (alpha <= 0.01) return;
  const { width, height } = ctx.canvas;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "rgba(233, 237, 241, 0.9)";
  ctx.fillRect(0, 0, width, height);
  const panelW = SAFE.w * 0.72;
  const panelH = 360;
  const x = width / 2 - panelW / 2;
  const y = height / 2 - panelH / 2;
  ctx.shadowColor = "rgba(30, 40, 55, 0.18)";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.roundRect(x, y, panelW, panelH, 40);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#1f2733";
  const titlePx = fitFont(ctx, repo, 800, 120, font, panelW - 120);
  ctx.font = `800 ${titlePx}px ${font}`;
  ctx.fillText(repo, width / 2, y + panelH * 0.42);
  ctx.fillStyle = "#46546a";
  const creditPx = fitFont(ctx, credit, 500, 38, font, panelW - 120);
  ctx.font = `500 ${creditPx}px ${font}`;
  ctx.fillText(credit, width / 2, y + panelH * 0.76);
  ctx.restore();
}
