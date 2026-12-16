import type { VideoScript } from "@/contracts";

export const FRAME_WIDTH = 1920;
export const FRAME_HEIGHT = 1080;
export const MARGIN = 96;
export const GRID_TOP = 120;
export const GRID_BOTTOM = 880;
export const CAPTION_BAND_TOP = 880;
export const CARD_GAP = 64;

export const TITLE_MS = 6000;
export const STORY_MS = 7000;
export const PART_APPEAR_MS = 1200;
export const PICTURE_HOLD_MS = 4000;
export const FLOW_STOP_MS = 2800;
export const FLOW_TAIL_MS = 3500;
export const STEP_MS = 8000;
export const SUMMARY_MS = 8000;
export const ARROW_MS = 600;
export const CROSSFADE_MS = 400;
export const PROGRESS_MS = 60000;
export const MAX_TOTAL_MS = 90000;
export const VOICE_GAP_MS = 500;
export const MAX_STEPS = 4;
export const MAX_FLOW_STOPS = 5;
export const CODE_WINDOW_LINES = 5;

export type Box = { x: number; y: number; width: number; height: number };

export type CardBox = Box & { index: number };

export type Cell = { row: number; col: number };

export type Arrow = { from: number; to: number; x1: number; y1: number; x2: number; y2: number };

export type LabelLayout = { size: number; lines: string[] };

export type SummaryRow = { y: number; pathY: number; whyY: number; bottom: number };

export type SummaryLayout = { titleY: number; rows: SummaryRow[]; footerY: number };

export type SceneKind = "title" | "story" | "big-picture" | "main-flow" | "steps" | "summary";

export type Scene = {
  kind: SceneKind;
  startMs: number;
  durationMs: number;
};

export type Slot = {
  key: string;
  startMs: number;
  durationMs: number;
  spoken: boolean;
};

export type Timeline = {
  scenes: Scene[];
  slots: Slot[];
  stepCount: number;
  partCount: number;
};

export function summaryNarration(file: string | undefined): string {
  const name = file ? file.split("/").pop() ?? file : "";
  return name ? `Start reading here: ${name} first.` : "Start reading here.";
}

export function fitsFrame(box: Box): boolean {
  return (
    box.x >= MARGIN &&
    box.y >= GRID_TOP &&
    box.x + box.width <= FRAME_WIDTH - MARGIN &&
    box.y + box.height <= GRID_BOTTOM
  );
}

export function snakeOrder(count: number): Cell[] {
  const total = Math.min(Math.max(count, 1), 7);
  if (total <= 4) {
    return Array.from({ length: total }, (_, index) => ({ row: 0, col: index }));
  }
  const topCount = Math.ceil(total / 2);
  const cells: Cell[] = [];
  for (let index = 0; index < topCount; index += 1) {
    cells.push({ row: 0, col: index });
  }
  for (let index = 0; index < total - topCount; index += 1) {
    cells.push({ row: 1, col: topCount - 1 - index });
  }
  return cells;
}

export function orderParts<T extends { moduleId: string }>(
  parts: T[],
  flow: { stops: { moduleId: string }[] } | null,
): T[] {
  const ordered: T[] = [];
  const used = new Set<string>();
  for (const stop of flow?.stops ?? []) {
    const part = parts.find((entry) => entry.moduleId === stop.moduleId && !used.has(entry.moduleId));
    if (!part) continue;
    ordered.push(part);
    used.add(part.moduleId);
  }
  for (const part of parts) {
    if (used.has(part.moduleId)) continue;
    ordered.push(part);
    used.add(part.moduleId);
  }
  return ordered;
}

export function gridFor(count: number): CardBox[] {
  const total = Math.min(Math.max(count, 1), 7);
  const cells = snakeOrder(total);
  const columns = total <= 4 ? total : Math.ceil(total / 2);
  const rows = total <= 4 ? 1 : 2;
  const areaWidth = FRAME_WIDTH - MARGIN * 2;
  const areaHeight = GRID_BOTTOM - GRID_TOP;
  const cardWidth = Math.floor((areaWidth - (columns - 1) * CARD_GAP) / columns);
  const cardHeight = Math.min(400, Math.floor((areaHeight - (rows - 1) * CARD_GAP) / rows));
  const gridHeight = rows * cardHeight + (rows - 1) * CARD_GAP;
  const top = GRID_TOP + Math.floor((areaHeight - gridHeight) / 2);

  return cells.map((cell, index) => ({
    index,
    x: MARGIN + cell.col * (cardWidth + CARD_GAP),
    y: top + cell.row * (cardHeight + CARD_GAP),
    width: cardWidth,
    height: cardHeight,
  }));
}

export function arrowsFor(boxes: Box[]): Arrow[] {
  const arrows: Arrow[] = [];
  for (let index = 0; index < boxes.length - 1; index += 1) {
    const from = boxes[index];
    const to = boxes[index + 1];
    if (!from || !to) continue;
    const fromCx = from.x + from.width / 2;
    const fromCy = from.y + from.height / 2;
    const toCx = to.x + to.width / 2;
    const toCy = to.y + to.height / 2;
    if (Math.abs(fromCy - toCy) < 1) {
      const right = toCx > fromCx;
      arrows.push({
        from: index,
        to: index + 1,
        x1: right ? from.x + from.width : from.x,
        y1: fromCy,
        x2: right ? to.x : to.x + to.width,
        y2: toCy,
      });
    } else {
      const down = toCy > fromCy;
      arrows.push({
        from: index,
        to: index + 1,
        x1: fromCx,
        y1: down ? from.y + from.height : from.y,
        x2: toCx,
        y2: down ? to.y : to.y + to.height,
      });
    }
  }
  return arrows;
}

export function wrapLabel(
  text: string,
  maxWidth: number,
  measure: (text: string, size: number) => number,
  sizes: readonly number[] = [48, 40],
): LabelLayout {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const wrap = (size: number): string[] => {
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (current && measure(next, size) > maxWidth) {
        lines.push(current);
        current = word;
      } else {
        current = next;
      }
    }
    if (current) lines.push(current);
    return lines;
  };
  const fallbackSize = sizes[sizes.length - 1] ?? 40;
  for (let index = 0; index < sizes.length; index += 1) {
    const size = sizes[index] ?? fallbackSize;
    const lines = wrap(size);
    if (lines.length <= 2 || index === sizes.length - 1) return { size, lines };
  }
  return { size: fallbackSize, lines: wrap(fallbackSize) };
}

export function labelBox(box: Box, lineCount: number, size: number): Box {
  const lineHeight = Math.round(size * 1.25);
  const bottom = box.y + box.height - 48;
  const top = bottom - (lineCount - 1) * lineHeight - size;
  return { x: box.x + 24, y: top, width: box.width - 48, height: bottom - top };
}

const WORDMARK_SAFE_X = MARGIN + 230;
const PILL_GAP = 2;

export function pillPosition(
  dot: { x: number; y: number },
  width: number,
  height: number,
  cards: Box[] = [],
): { x: number; y: number } {
  const above = (anchor: Box, centerX: number) => {
    let x = centerX - width / 2;
    x = Math.min(Math.max(x, MARGIN), FRAME_WIDTH - MARGIN - width);
    const y = anchor.y - height - PILL_GAP;
    if (y < 96 && x < WORDMARK_SAFE_X && x + width > MARGIN) {
      x = Math.min(WORDMARK_SAFE_X, FRAME_WIDTH - MARGIN - width);
    }
    return { x, y };
  };
  const containing = cards.find(
    (box) => dot.x >= box.x && dot.x <= box.x + box.width && dot.y >= box.y && dot.y <= box.y + box.height,
  );
  if (containing) return above(containing, dot.x);
  const column = cards.find((box) => dot.x >= box.x && dot.x <= box.x + box.width && dot.y >= box.y);
  if (column) return above(column, dot.x);
  const row = cards.find((box) => dot.y >= box.y && dot.y <= box.y + box.height);
  if (row) return above(row, dot.x);
  return above(cards[0] ?? { x: MARGIN, y: GRID_TOP, width: 0, height: 0 }, dot.x);
}

export function summaryLayout(count: number): SummaryLayout {
  const total = Math.min(Math.max(count, 0), 3);
  const rows: SummaryRow[] = [];
  for (let index = 0; index < total; index += 1) {
    const y = 320 + index * 190;
    rows.push({ y, pathY: y + 36, whyY: y + 112, bottom: y + 150 });
  }
  return { titleY: 200, rows, footerY: 1000 };
}

export function codeWindow(focusLine: number, lines: [number, number]): [number, number] {
  const start = Math.min(lines[0], lines[1]);
  const end = Math.max(lines[0], lines[1]);
  const focus = Math.min(Math.max(Math.round(focusLine), start), end);
  const half = Math.floor(CODE_WINDOW_LINES / 2);
  return [Math.max(start, focus - half), Math.min(end, focus + half)];
}

export type SceneScriptInput = Pick<VideoScript, "flow" | "tagline"> & {
  partCount: number;
  stepCount: number;
  durations?: Record<string, number>;
};

type Entry = {
  kind: SceneKind;
  ms: number;
  parts: { key: string; ms: number; spoken: boolean }[];
  tail: { key: string; ms: number; spoken: boolean } | null;
};

const hasAudio = (audioMs: number | undefined): audioMs is number => audioMs !== undefined && audioMs > 0;

const voiced = (audioMs: number | undefined, base: number): number => {
  if (!hasAudio(audioMs)) return base;
  return Math.max(base, audioMs + VOICE_GAP_MS);
};

function layoutEntries(
  durations: Record<string, number>,
  partCount: number,
  stepCount: number,
  flowStops: number,
  speakParts: boolean,
): Entry[] {
  const pictureParts = Array.from({ length: partCount }, (_, index) => {
    const key = `part-${index}`;
    const ms = speakParts ? voiced(durations[key], PART_APPEAR_MS) : PART_APPEAR_MS;
    return { key, ms, spoken: speakParts && hasAudio(durations[key]) };
  });
  const pictureHold = speakParts ? 0 : PICTURE_HOLD_MS;
  const picture: Entry = {
    kind: "big-picture",
    ms: pictureParts.reduce((sum, part) => sum + part.ms, 0) + pictureHold,
    parts: pictureParts,
    tail: speakParts ? null : { key: "picture-hold", ms: pictureHold, spoken: false },
  };

  const titleMs = voiced(durations.title, TITLE_MS);
  const storyMs = voiced(durations.story, STORY_MS);
  const entries: Entry[] = [
    {
      kind: "title",
      ms: titleMs,
      parts: [],
      tail: { key: "title", ms: titleMs, spoken: hasAudio(durations.title) },
    },
    {
      kind: "story",
      ms: storyMs,
      parts: [],
      tail: { key: "story", ms: storyMs, spoken: hasAudio(durations.story) },
    },
    picture,
  ];

  if (flowStops > 0) {
    const stops = Array.from({ length: flowStops }, (_, index) => {
      const key = `flow-${index}`;
      const ms = voiced(durations[key], FLOW_STOP_MS);
      return { key, ms, spoken: hasAudio(durations[key]) };
    });
    entries.push({
      kind: "main-flow",
      ms: stops.reduce((sum, stop) => sum + stop.ms, 0) + FLOW_TAIL_MS,
      parts: stops,
      tail: { key: "flow-tail", ms: FLOW_TAIL_MS, spoken: false },
    });
  }

  for (let index = 0; index < stepCount; index += 1) {
    const key = `step-${index}`;
    const ms = voiced(durations[key], STEP_MS);
    entries.push({
      kind: "steps",
      ms,
      parts: [],
      tail: { key, ms, spoken: hasAudio(durations[key]) },
    });
  }

  const summaryMs = voiced(durations.summary, SUMMARY_MS);
  entries.push({
    kind: "summary",
    ms: summaryMs,
    parts: [],
    tail: { key: "summary", ms: summaryMs, spoken: hasAudio(durations.summary) },
  });

  return entries;
}

function entryTotal(entries: Entry[]): number {
  return entries.reduce((sum, entry) => sum + entry.ms, 0);
}

function flatten(entries: Entry[], target: number): { scenes: Scene[]; slots: Slot[] } {
  const rawTotal = entryTotal(entries);
  const stretch = (target - rawTotal) / entries.length;
  const entryMs = entries.map((entry) => Math.round(entry.ms + stretch));
  let drift = target - entryMs.reduce((sum, value) => sum + value, 0);
  if (drift > 0) {
    const lastEntry = entryMs.length - 1;
    if (lastEntry >= 0) entryMs[lastEntry] = (entryMs[lastEntry] ?? 0) + drift;
    drift = 0;
  }
  const order = entryMs.map((_, index) => index).sort((a, b) => (entryMs[b] ?? 0) - (entryMs[a] ?? 0));
  for (const index of order) {
    if (drift >= 0) break;
    const entry = entries[index]!;
    const room = Math.max((entryMs[index] ?? 0) - entry.ms, 0);
    const take = Math.min(room, -drift);
    entryMs[index] = (entryMs[index] ?? 0) - take;
    drift += take;
  }

  const scenes: Scene[] = [];
  const slots: Slot[] = [];
  let cursor = 0;
  entries.forEach((entry, index) => {
    const durationMs = entryMs[index] ?? entry.ms;
    const extra = Math.max(durationMs - entry.ms, 0);
    scenes.push({ kind: entry.kind, startMs: cursor, durationMs });
    let inner = cursor;
    entry.parts.forEach((part, partIndex) => {
      const isLastSlot = partIndex === entry.parts.length - 1 && !entry.tail;
      const partMs = part.ms + (isLastSlot ? extra : 0);
      slots.push({ key: part.key, startMs: inner, durationMs: partMs, spoken: part.spoken });
      inner += partMs;
    });
    if (entry.tail) {
      slots.push({ key: entry.tail.key, startMs: inner, durationMs: entry.tail.ms + extra, spoken: entry.tail.spoken });
    }
    cursor += durationMs;
  });
  return { scenes, slots };
}

function baseFor(kind: SceneKind): number {
  if (kind === "title") return TITLE_MS;
  if (kind === "story") return STORY_MS;
  if (kind === "big-picture") return PICTURE_HOLD_MS;
  if (kind === "main-flow") return FLOW_STOP_MS;
  if (kind === "steps") return STEP_MS;
  return SUMMARY_MS;
}

export function buildTimeline(script: SceneScriptInput): Timeline {
  const partCount = Math.min(Math.max(script.partCount, 1), 7);
  const durations = script.durations ?? {};
  const flowStops =
    script.flow && script.flow.stops.length >= 2 ? Math.min(script.flow.stops.length, MAX_FLOW_STOPS) : 0;

  let stepCount = Math.min(Math.max(script.stepCount, 0), MAX_STEPS);
  let speakParts = Object.values(durations).some((value) => value > 0);
  let entries = layoutEntries(durations, partCount, stepCount, flowStops, speakParts);

  if (entryTotal(entries) > MAX_TOTAL_MS) {
    speakParts = false;
    entries = layoutEntries(durations, partCount, stepCount, flowStops, speakParts);
  }

  while (entryTotal(entries) > MAX_TOTAL_MS && stepCount > 0) {
    stepCount -= 1;
    entries = layoutEntries(durations, partCount, stepCount, flowStops, speakParts);
  }

  if (entryTotal(entries) > MAX_TOTAL_MS) {
    const drops: { entry: number; slot: number; ms: number; base: number }[] = [];
    entries.forEach((entry, entryIndex) => {
      if (entry.tail && entry.tail.spoken) {
        drops.push({ entry: entryIndex, slot: -1, ms: entry.tail.ms, base: baseFor(entry.kind) });
      }
      entry.parts.forEach((part, slotIndex) => {
        if (part.spoken) drops.push({ entry: entryIndex, slot: slotIndex, ms: part.ms, base: PART_APPEAR_MS });
      });
    });
    drops.sort((a, b) => b.ms - b.base - (a.ms - a.base));
    for (const drop of drops) {
      if (entryTotal(entries) <= MAX_TOTAL_MS) break;
      const entry = entries[drop.entry]!;
      const delta = Math.max(drop.ms - drop.base, 0);
      if (delta <= 0) continue;
      if (drop.slot < 0 && entry.tail) {
        entry.tail.ms = drop.base;
        entry.tail.spoken = false;
      } else {
        const part = entry.parts[drop.slot];
        if (!part) continue;
        part.ms = drop.base;
        part.spoken = false;
      }
      entry.ms -= delta;
    }
  }

  const target = Math.min(Math.max(entryTotal(entries), PROGRESS_MS), MAX_TOTAL_MS);
  const { scenes, slots } = flatten(entries, target);
  return { scenes, slots, stepCount, partCount };
}

export function buildScenes(script: SceneScriptInput): Scene[] {
  return buildTimeline(script).scenes;
}
