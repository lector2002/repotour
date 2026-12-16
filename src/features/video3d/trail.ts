import { COLORS, fillRoundRect } from "@/features/video/canvasDraw";
import type { LoadedFonts } from "@/features/video/fonts";
import { FRAME_WIDTH } from "@/features/video/layout";
import { BAND_TOP } from "./codePanel";
import type { Rect } from "./labels";

const TRAIL_SIZES = [56, 48, 40, 32];
const TRAIL_MAX_WIDTH = 1760;
const CHIP_PAD = 0.6;
const ARROW = "›";

export function flowTrailLabels(parts: { moduleId: string; label: string }[], stops: { moduleId: string }[]): string[] {
  return stops.flatMap((stop) => {
    const part = parts.find((entry) => entry.moduleId === stop.moduleId);
    return part ? [part.label] : [];
  });
}

export function trailFontSize(measure: (size: number) => number, maxWidth: number): number {
  return TRAIL_SIZES.find((size) => measure(size) <= maxWidth) ?? TRAIL_SIZES[TRAIL_SIZES.length - 1]!;
}

function trailWidths(ctx: CanvasRenderingContext2D, labels: string[], size: number, fonts: LoadedFonts) {
  ctx.font = `600 ${size}px ${fonts.sans}`;
  const chips = labels.map((label) => ctx.measureText(label).width + size * CHIP_PAD * 2);
  const arrow = ctx.measureText(ARROW).width + size;
  return { chips, arrow, total: chips.reduce((sum, width) => sum + width, 0) + arrow * (labels.length - 1) };
}

export function drawFlowTrail(
  ctx: CanvasRenderingContext2D,
  labels: string[],
  active: number,
  fonts: LoadedFonts,
  alpha: number,
): Rect | null {
  if (labels.length < 2 || alpha <= 0) return null;
  const size = trailFontSize((candidate) => trailWidths(ctx, labels, candidate, fonts).total, TRAIL_MAX_WIDTH);
  const { chips, arrow, total } = trailWidths(ctx, labels, size, fonts);
  const height = Math.round(size * 1.6);
  const top = BAND_TOP - height - 28;
  let x = (FRAME_WIDTH - total) / 2;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `600 ${size}px ${fonts.sans}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  labels.forEach((label, index) => {
    const width = chips[index]!;
    const isActive = index === active;
    fillRoundRect(ctx, x, top, width, height, height / 2, isActive ? COLORS.accent : "rgba(15, 21, 29, 0.88)");
    ctx.fillStyle = isActive ? COLORS.bg : index < active ? COLORS.text : COLORS.secondary;
    ctx.fillText(label, x + width / 2, top + height / 2 + 1);
    x += width;
    if (index < labels.length - 1) {
      ctx.fillStyle = COLORS.secondary;
      ctx.fillText(ARROW, x + arrow / 2, top + height / 2);
      x += arrow;
    }
  });
  ctx.restore();
  return { x: (FRAME_WIDTH - total) / 2, y: top, width: total, height };
}
