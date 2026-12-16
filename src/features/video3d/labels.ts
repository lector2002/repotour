export type Rect = { x: number; y: number; width: number; height: number };

export type LabelRequest = {
  key: string;
  text: string;
  x: number;
  y: number;
  width: number;
  size?: number;
  height?: number;
  alpha?: number;
};

export type LabelBox = {
  key: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  size: number;
  alpha: number;
};

export const LABEL_SIZE = 44;
export const LABEL_HEIGHT = 68;
export const LABEL_GAP = 10;
export const LABEL_STEP = 8;
export const LABEL_MARGIN = 24;
export const LABEL_MAX_LIFT = 260;
export const WORDMARK_BOX: Rect = { x: 0, y: 0, width: 300, height: 60 };
export const RISE_LABEL_THRESHOLD = 0.6;

export function labelAlphaForRise(rise: number): number {
  if (rise <= RISE_LABEL_THRESHOLD) return 0;
  return Math.min((rise - RISE_LABEL_THRESHOLD) / (1 - RISE_LABEL_THRESHOLD), 1);
}

function intersects(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

export function placeLabels(requests: LabelRequest[], bandTop: number, frameWidth: number, masks: Rect[] = []): LabelBox[] {
  const placed: LabelBox[] = [];
  const sorted = [...requests].sort((a, b) => a.y - b.y);
  for (const request of sorted) {
    const size = request.size ?? LABEL_SIZE;
    const height = request.height ?? LABEL_HEIGHT;
    const alpha = request.alpha ?? 1;
    let x = request.x - request.width / 2;
    x = Math.min(Math.max(x, LABEL_MARGIN), Math.max(frameWidth - LABEL_MARGIN - request.width, LABEL_MARGIN));
    let y = request.y - height / 2;
    if (masks.some((mask) => intersects({ x, y, width: request.width, height }, mask))) continue;
    let guard = 0;
    let fits = false;
    while (guard <= LABEL_MAX_LIFT) {
      const candidate = { x, y, width: request.width, height };
      const collides =
        placed.some((other) => intersects(candidate, other)) ||
        masks.some((mask) => intersects(candidate, mask)) ||
        intersects(candidate, WORDMARK_BOX) ||
        y + height > bandTop ||
        y < 0;
      if (!collides) {
        fits = true;
        break;
      }
      y -= LABEL_STEP;
      guard += 1;
    }
    if (!fits) continue;
    placed.push({ key: request.key, text: request.text, x, y, width: request.width, height, size, alpha });
  }
  return placed;
}

export { intersects as labelsIntersect };
