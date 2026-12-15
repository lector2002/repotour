import type { TourSpec, TourStep } from "@/contracts";
import { stripInline } from "@/lib/inlineMarkdown";
import type { Depth } from "@/features/player/types";

export type TimelineSegmentKind = "intro" | "step" | "outro";

export type TimelineSegment = {
  kind: TimelineSegmentKind;
  position: number;
  stepIndex: number;
  startMs: number;
  durationMs: number;
};

export type Timeline = {
  depth: Depth;
  segments: TimelineSegment[];
  totalMs: number;
};

export type TimelinePoint = {
  segment: TimelineSegment;
  position: number;
  progress: number;
  localMs: number;
};

export const INTRO_MS = 4000;
export const OUTRO_MS = 4000;
export const MIN_STEP_MS = 5000;
export const MAX_STEP_MS = 9000;
export const MIN_TOTAL_MS = 60000;
export const MAX_TOTAL_MS = 90000;
export const MAX_STEPS = 10;
export const WORDS_PER_SECOND = 2.7;

export function narrationForStep(step: TourStep, depth: Depth): string {
  const direct = step.narration[depth];
  const raw = direct?.trim() ? direct : step.narration.developer || step.narration.beginner || step.narration.expert || "";
  return stripInline(raw);
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function stepDurationMs(text: string): number {
  const natural = Math.round((countWords(text) / WORDS_PER_SECOND) * 1000);
  return Math.min(MAX_STEP_MS, Math.max(MIN_STEP_MS, natural));
}

export function pickStepIndexes(total: number, max = MAX_STEPS): number[] {
  if (total <= 0) return [];
  if (total <= max) return Array.from({ length: total }, (_, index) => index);
  return Array.from({ length: max }, (_, index) => Math.round((index * (total - 1)) / (max - 1)));
}

function scaleStepDurations(raw: number[], targetTotalMs: number): number[] {
  const fixed = INTRO_MS + OUTRO_MS;
  const rawTotal = raw.reduce((sum, value) => sum + value, 0);
  if (raw.length === 0 || rawTotal <= 0) return raw;
  const stepTotal = targetTotalMs - fixed;
  const scaled = raw.map((value) => Math.round((value / rawTotal) * stepTotal));
  const drift = stepTotal - scaled.reduce((sum, value) => sum + value, 0);
  const last = scaled.length - 1;
  scaled[last] = (scaled[last] ?? 0) + drift;
  return scaled;
}

export function buildTimeline(spec: TourSpec, depth: Depth): Timeline {
  const picked = pickStepIndexes(spec.steps.length);
  const raw = picked.map((index) => {
    const step = spec.steps[index];
    return step ? stepDurationMs(narrationForStep(step, depth)) : MIN_STEP_MS;
  });

  let durations = raw;
  const rawTotal = INTRO_MS + OUTRO_MS + raw.reduce((sum, value) => sum + value, 0);
  if (raw.length > 0 && (rawTotal < MIN_TOTAL_MS || rawTotal > MAX_TOTAL_MS)) {
    const target = Math.min(MAX_TOTAL_MS, Math.max(MIN_TOTAL_MS, rawTotal));
    durations = scaleStepDurations(raw, target);
  }

  const segments: TimelineSegment[] = [];
  let cursor = 0;
  const push = (kind: TimelineSegmentKind, stepIndex: number, durationMs: number) => {
    segments.push({ kind, position: segments.length, stepIndex, startMs: cursor, durationMs });
    cursor += durationMs;
  };

  push("intro", -1, INTRO_MS);
  picked.forEach((stepIndex, index) => push("step", stepIndex, durations[index] ?? MIN_STEP_MS));
  push("outro", -1, OUTRO_MS);

  return { depth, segments, totalMs: cursor };
}

export function segmentAt(timeline: Timeline, tMs: number): TimelinePoint {
  const total = timeline.totalMs;
  const clamped = Math.min(Math.max(tMs, 0), total);
  const segments = timeline.segments;
  const lastIndex = segments.length - 1;
  let position = lastIndex;
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    if (!segment) continue;
    if (clamped < segment.startMs + segment.durationMs || index === lastIndex) {
      position = index;
      break;
    }
  }
  const segment = segments[position] ?? {
    kind: "intro" as const,
    position: 0,
    stepIndex: -1,
    startMs: 0,
    durationMs: Math.max(total, 1),
  };
  const localMs = Math.min(Math.max(clamped - segment.startMs, 0), segment.durationMs);
  const progress = segment.durationMs > 0 ? localMs / segment.durationMs : 1;
  return { segment, position, progress, localMs };
}
