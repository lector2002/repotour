import { FRAME_HEIGHT, FRAME_WIDTH } from "@/features/video/layout";

export type Rect = { x: number; y: number; width: number; height: number };

export const SAFE: Rect = {
  x: Math.round(FRAME_WIDTH * 0.08),
  y: Math.round(FRAME_HEIGHT * 0.08),
  width: FRAME_WIDTH - 2 * Math.round(FRAME_WIDTH * 0.08),
  height: FRAME_HEIGHT - 2 * Math.round(FRAME_HEIGHT * 0.08),
};

export const ACTIVE_SCALE = 1.1;
export const TILE_TOP = 290;
export const TILE_HEIGHT = 380;
export const TILE_GAP = 56;
export const TILE_MAX_WIDTH = 400;
export const TRACK_Y = 200;
export const TRAVELLER = { width: 108, height: 78 };
export const CAPTION = { centerY: 840, width: 1500, sizes: [56, 50], lineHeight: 1.28 };

export function tileRects(count: number): Rect[] {
  const total = Math.max(count, 1);
  const fit = (SAFE.width - (total - 1) * TILE_GAP) / (total + (ACTIVE_SCALE - 1));
  const width = Math.min(TILE_MAX_WIDTH, Math.floor(fit));
  const rowWidth = total * width + (total - 1) * TILE_GAP;
  const left = Math.round((FRAME_WIDTH - rowWidth) / 2);
  return Array.from({ length: total }, (_, index) => ({
    x: left + index * (width + TILE_GAP),
    y: TILE_TOP,
    width,
    height: TILE_HEIGHT,
  }));
}

export function scaledRect(rect: Rect, scale: number): Rect {
  const width = rect.width * scale;
  const height = rect.height * scale;
  return { x: rect.x + (rect.width - width) / 2, y: rect.y + (rect.height - height) / 2, width, height };
}

export function captionRect(lines: number, size: number): Rect {
  const height = lines * size * CAPTION.lineHeight;
  return { x: (FRAME_WIDTH - CAPTION.width) / 2, y: CAPTION.centerY - height / 2, width: CAPTION.width, height };
}

export function travellerCenter(rects: Rect[], position: number): { x: number; y: number } {
  const last = rects.length - 1;
  const clamped = Math.min(Math.max(position, 0), last);
  const from = rects[Math.floor(clamped)]!;
  const to = rects[Math.min(Math.floor(clamped) + 1, last)]!;
  const fraction = clamped - Math.floor(clamped);
  const fromX = from.x + from.width / 2;
  const toX = to.x + to.width / 2;
  return { x: fromX + (toX - fromX) * fraction, y: TRACK_Y };
}

export function travellerRect(center: { x: number; y: number }): Rect {
  return { x: center.x - TRAVELLER.width / 2, y: center.y - TRAVELLER.height / 2, width: TRAVELLER.width, height: TRAVELLER.height };
}

export function inside(inner: Rect, outer: Rect = SAFE): boolean {
  return (
    inner.x >= outer.x - 0.5 &&
    inner.y >= outer.y - 0.5 &&
    inner.x + inner.width <= outer.x + outer.width + 0.5 &&
    inner.y + inner.height <= outer.y + outer.height + 0.5
  );
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}
