import { COLORS, fillRoundRect, roundRectPath, truncateToWidth, wrapText } from "@/features/video/canvasDraw";
import type { LoadedFonts } from "@/features/video/fonts";
import { drawIcon } from "@/features/video/icons";
import { FRAME_HEIGHT, FRAME_WIDTH } from "@/features/video/layout";
import { ACTIVE_SCALE, CAPTION, scaledRect, TRACK_Y, TRAVELLER, travellerCenter, type Rect } from "./geometry";
import type { Frame } from "./motion";
import type { FlatPlan, PlanTile, Traveller } from "./plan";

const TILE_FILL = "#1a212b";
const TILE_EDGE = "rgba(232, 236, 241, 0.10)";
const ICON_REST = "#dfe5ec";
const DIM_ALPHA = 0.45;

function allLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (current && ctx.measureText(next).width > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: (size: number) => string,
  sizes: number[],
  maxWidth: number,
  maxLines: number,
): { size: number; lines: string[] } {
  for (const size of sizes) {
    ctx.font = font(size);
    const lines = allLines(ctx, text, maxWidth);
    if (lines.length <= maxLines && lines.every((line) => ctx.measureText(line).width <= maxWidth)) return { size, lines };
  }
  const size = sizes[sizes.length - 1]!;
  ctx.font = font(size);
  return { size, lines: wrapText(ctx, text, maxWidth, maxLines) };
}

function drawBackground(ctx: CanvasRenderingContext2D): void {
  const gradient = ctx.createLinearGradient(0, 0, 0, FRAME_HEIGHT);
  gradient.addColorStop(0, "#111821");
  gradient.addColorStop(1, "#0a0d12");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
}

function drawTile(ctx: CanvasRenderingContext2D, tile: PlanTile, rect: Rect, state: Frame["tiles"][number], rowAlpha: number, fonts: LoadedFonts): void {
  const alpha = rowAlpha * (1 - (1 - DIM_ALPHA) * state.dim);
  if (alpha <= 0.01) return;
  const box = scaledRect(rect, 1 + (ACTIVE_SCALE - 1) * state.focus);
  const scale = box.width / rect.width;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 16;
  fillRoundRect(ctx, box.x, box.y, box.width, box.height, 28 * scale, TILE_FILL);
  ctx.shadowColor = "transparent";
  if (state.lit > 0) {
    ctx.globalAlpha = alpha * state.lit * 0.1;
    fillRoundRect(ctx, box.x, box.y, box.width, box.height, 28 * scale, COLORS.accent);
  }
  ctx.globalAlpha = alpha;
  roundRectPath(ctx, box.x + 1.5, box.y + 1.5, box.width - 3, box.height - 3, 27 * scale);
  ctx.strokeStyle = TILE_EDGE;
  ctx.lineWidth = 3;
  ctx.stroke();
  if (state.lit > 0) {
    ctx.globalAlpha = alpha * state.lit;
    roundRectPath(ctx, box.x + 2, box.y + 2, box.width - 4, box.height - 4, 26 * scale);
    ctx.strokeStyle = COLORS.accent;
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  const centerX = box.x + box.width / 2;
  const iconY = box.y + box.height * 0.36;
  const iconSize = 132 * scale;
  if (state.lit < 1) drawIcon(ctx, tile.icon, centerX, iconY, alpha * (1 - state.lit), ICON_REST, iconSize, 7 * scale);
  if (state.lit > 0) drawIcon(ctx, tile.icon, centerX, iconY, alpha * state.lit, COLORS.accent, iconSize, 7 * scale);

  ctx.globalAlpha = alpha;
  const labelFont = (size: number) => `600 ${size * scale}px ${fonts.sans}`;
  const labelWidth = (rect.width - 40) * scale;
  const twoLines = fitText(ctx, tile.label, labelFont, [40, 36, 32], labelWidth, 2);
  const label = twoLines.lines.join(" ") === tile.label.trim().replace(/\s+/g, " ") ? twoLines : fitText(ctx, tile.label, labelFont, [32, 30], labelWidth, 3);
  ctx.font = `600 ${label.size * scale}px ${fonts.sans}`;
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lineHeight = label.size * 1.2 * scale;
  const labelY = box.y + box.height * 0.76 - ((label.lines.length - 1) * lineHeight) / 2;
  label.lines.forEach((line, index) => ctx.fillText(line, centerX, labelY + index * lineHeight));
  ctx.restore();
}

function drawTrack(ctx: CanvasRenderingContext2D, rects: Rect[], frame: Frame): void {
  if (rects.length < 2 || frame.rowAlpha <= 0) return;
  const first = rects[0]!;
  const last = rects[rects.length - 1]!;
  ctx.save();
  ctx.globalAlpha = frame.rowAlpha;
  ctx.strokeStyle = "rgba(232, 236, 241, 0.18)";
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 14]);
  ctx.beginPath();
  ctx.moveTo(first.x + first.width / 2, TRACK_Y);
  ctx.lineTo(last.x + last.width / 2, TRACK_Y);
  ctx.stroke();
  ctx.setLineDash([]);
  rects.forEach((rect, index) => {
    const lit = frame.tiles[index]?.lit ?? 0;
    ctx.beginPath();
    ctx.arc(rect.x + rect.width / 2, TRACK_Y, 7, 0, Math.PI * 2);
    ctx.fillStyle = lit > 0.5 ? COLORS.accent : "rgba(232, 236, 241, 0.35)";
    ctx.fill();
  });
  ctx.restore();
}

function drawTraveller(ctx: CanvasRenderingContext2D, kind: Traveller, rects: Rect[], frame: Frame): void {
  const alpha = frame.traveller.alpha * frame.rowAlpha;
  if (alpha <= 0.01 || rects.length === 0) return;
  const center = travellerCenter(rects, frame.traveller.position);
  const { width, height } = TRAVELLER;
  const k = width / 72;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  if (kind === "envelope") {
    fillRoundRect(ctx, center.x - width / 2, center.y - height / 2, width, height, 8 * k, "#f4f6f8");
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 4 * k;
    ctx.beginPath();
    ctx.moveTo(center.x - width / 2 + 6 * k, center.y - height / 2 + 7 * k);
    ctx.lineTo(center.x, center.y + 4 * k);
    ctx.lineTo(center.x + width / 2 - 6 * k, center.y - height / 2 + 7 * k);
    ctx.stroke();
  } else {
    const docWidth = height;
    const docHeight = width * 0.86;
    const left = center.x - docWidth / 2;
    const top = center.y - docHeight / 2;
    fillRoundRect(ctx, left, top, docWidth, docHeight, 6 * k, "#f4f6f8");
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 4 * k;
    ctx.beginPath();
    for (let row = 0; row < 3; row += 1) {
      const y = top + (18 + row * 12) * k;
      ctx.moveTo(left + 10 * k, y);
      ctx.lineTo(left + docWidth - (row === 2 ? 22 : 10) * k, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawCaption(ctx: CanvasRenderingContext2D, text: string, alpha: number, fonts: LoadedFonts): void {
  if (alpha <= 0.01 || !text.trim()) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const fitted = fitText(ctx, text, (size) => `500 ${size}px ${fonts.body}`, [CAPTION.sizes[0]!], CAPTION.width, 2);
  const caption = fitted.lines.length <= 2 && fitted.size === CAPTION.sizes[0]
    ? fitted
    : fitText(ctx, text, (size) => `500 ${size}px ${fonts.body}`, [CAPTION.sizes[1]!], CAPTION.width, 3);
  ctx.font = `500 ${caption.size}px ${fonts.body}`;
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lineHeight = caption.size * CAPTION.lineHeight;
  const top = CAPTION.centerY - ((caption.lines.length - 1) * lineHeight) / 2;
  caption.lines.forEach((line, index) => ctx.fillText(line, FRAME_WIDTH / 2, top + index * lineHeight));
  ctx.restore();
}

function drawTitle(ctx: CanvasRenderingContext2D, plan: FlatPlan, alpha: number, fonts: LoadedFonts): void {
  if (alpha <= 0.01) return;
  const rise = (1 - alpha) * 16;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = COLORS.secondary;
  ctx.font = `500 40px ${fonts.mono}`;
  ctx.fillText(truncateToWidth(ctx, plan.owner, 1400), FRAME_WIDTH / 2, 330 + rise);
  ctx.fillStyle = COLORS.text;
  const name = fitText(ctx, plan.repo, (size) => `600 ${size}px ${fonts.sans}`, [136, 112, 96], 1500, 1);
  ctx.font = `600 ${name.size}px ${fonts.sans}`;
  ctx.fillText(name.lines[0] ?? plan.repo, FRAME_WIDTH / 2, 440 + rise);
  const tagline = fitText(ctx, plan.tagline, (size) => `400 ${size}px ${fonts.body}`, [54, 48], 1400, 2);
  ctx.font = `400 ${tagline.size}px ${fonts.body}`;
  ctx.fillStyle = COLORS.secondary;
  tagline.lines.forEach((line, index) => ctx.fillText(line, FRAME_WIDTH / 2, 590 + index * tagline.size * 1.3 + rise));
  ctx.restore();
}

function drawEnd(ctx: CanvasRenderingContext2D, plan: FlatPlan, credit: string, alpha: number, fonts: LoadedFonts): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = COLORS.text;
  ctx.font = `600 76px ${fonts.sans}`;
  ctx.fillText("Want to read the code?", FRAME_WIDTH / 2, 380);
  if (plan.startFile) {
    ctx.fillStyle = COLORS.secondary;
    ctx.font = `400 46px ${fonts.body}`;
    ctx.fillText(truncateToWidth(ctx, `This is the file where ${plan.repo} begins.`, 1500), FRAME_WIDTH / 2, 490);
    ctx.font = `500 50px ${fonts.mono}`;
    const file = truncateToWidth(ctx, plan.startFile, 1300);
    const width = ctx.measureText(file).width + 72;
    fillRoundRect(ctx, FRAME_WIDTH / 2 - width / 2, 550, width, 92, 20, "rgba(94, 234, 212, 0.12)");
    ctx.fillStyle = COLORS.accent;
    ctx.fillText(file, FRAME_WIDTH / 2, 597);
  }
  ctx.fillStyle = COLORS.tertiary;
  ctx.font = `400 34px ${fonts.body}`;
  ctx.fillText(truncateToWidth(ctx, credit, 1500), FRAME_WIDTH / 2, 900);
  ctx.restore();
}

export function captionFor(plan: FlatPlan, frame: Frame): string {
  if (frame.scene.kind === "overview") return plan.overview;
  if (frame.scene.kind === "tile") return plan.tiles[frame.scene.tile]?.caption ?? "";
  if (frame.scene.kind === "recap") return plan.recap;
  return "";
}

export function drawFrame(ctx: CanvasRenderingContext2D, plan: FlatPlan, rects: Rect[], frame: Frame, credit: string, fonts: LoadedFonts): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  drawBackground(ctx);
  drawTitle(ctx, plan, frame.titleAlpha, fonts);
  if (frame.rowAlpha > 0.01) {
    drawTrack(ctx, rects, frame);
    const order = rects.map((_, index) => index).sort((a, b) => (frame.tiles[a]?.focus ?? 0) - (frame.tiles[b]?.focus ?? 0));
    for (const index of order) {
      const tile = plan.tiles[index];
      const rect = rects[index];
      const state = frame.tiles[index];
      if (tile && rect && state) drawTile(ctx, tile, rect, state, frame.rowAlpha, fonts);
    }
    drawTraveller(ctx, plan.traveller, rects, frame);
  }
  drawCaption(ctx, captionFor(plan, frame), frame.captionAlpha, fonts);
  drawEnd(ctx, plan, credit, frame.endAlpha, fonts);
  if (frame.veil > 0) {
    ctx.globalAlpha = frame.veil;
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
    ctx.globalAlpha = 1;
  }
}
