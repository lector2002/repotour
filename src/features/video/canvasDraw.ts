import { FRAME_HEIGHT, FRAME_WIDTH, MARGIN } from "./layout";

export const COLORS = {
  bg: "#0a0c10",
  panel: "#11151b",
  overlay: "#171c24",
  hairline: "#232a35",
  text: "#e8ecf1",
  secondary: "#a2adba",
  tertiary: "#6b7686",
  accent: "#5eead4",
} as const;

export const DOT_GRID = 24;

export function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

export function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  fill: string,
): void {
  roundRectPath(ctx, x, y, width, height, radius);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function strokeRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  stroke: string,
  lineWidth = 1,
): void {
  roundRectPath(ctx, x, y, width, height, radius);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

export function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    } else {
      current = next;
    }
  }
  if (lines.length < maxLines && current) lines.push(current);
  const lastIndex = lines.length - 1;
  const last = lines[lastIndex];
  if (last && ctx.measureText(last).width > maxWidth) {
    let clipped = last;
    while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) clipped = clipped.slice(0, -1);
    lines[lastIndex] = `${clipped}…`;
  }
  return lines;
}

export function truncateToWidth(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) clipped = clipped.slice(0, -1);
  return `${clipped}…`;
}

export function drawBackground(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);

  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
  for (let x = DOT_GRID; x < FRAME_WIDTH; x += DOT_GRID) {
    for (let y = DOT_GRID; y < FRAME_HEIGHT; y += DOT_GRID) {
      ctx.fillRect(x - 1, y - 1, 2, 2);
    }
  }
  ctx.restore();
}

export function drawWordmark(ctx: CanvasRenderingContext2D, fonts: { sans: string }): void {
  ctx.save();
  ctx.fillStyle = COLORS.accent;
  roundRectPath(ctx, MARGIN, 66, 14, 14, 4);
  ctx.fill();
  ctx.fillStyle = COLORS.text;
  ctx.font = `600 32px ${fonts.sans}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("RepoTour", MARGIN + 26, 74);
  ctx.restore();
}

export function drawCaption(ctx: CanvasRenderingContext2D, text: string, fonts: { sans: string }, alpha: number): void {
  if (!text.trim() || alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(Math.max(alpha, 0), 1);
  ctx.font = `600 56px ${fonts.sans}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#e8ecf1";
  const lines = wrapText(ctx, text, 1600, 2);
  let baseY = FRAME_HEIGHT - 118 - (lines.length - 1) * 34;
  for (const line of lines) {
    ctx.fillText(line, FRAME_WIDTH / 2, baseY);
    baseY += 68;
  }
  ctx.restore();
}

export function drawProgress(ctx: CanvasRenderingContext2D, ratio: number): void {
  const height = 6;
  ctx.fillStyle = COLORS.hairline;
  ctx.fillRect(0, FRAME_HEIGHT - height, FRAME_WIDTH, height);
  ctx.fillStyle = COLORS.accent;
  ctx.fillRect(0, FRAME_HEIGHT - height, FRAME_WIDTH * Math.min(Math.max(ratio, 0), 1), height);
}
