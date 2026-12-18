import type { SimpleSceneRecord } from "@/contracts";

export const TRAVEL_MS = 1200;
export const OPEN_MS = 3000;
export const ROW_MS = 1000;
export const END_MS = 3000;
export const HOLD_BASE_MS = 1600;
export const HOLD_PER_WORD_MS = 300;
export const MIN_HOLD_MS = 3000;
export const MIN_TOTAL_MS = 30_000;
export const MAX_TOTAL_MS = 60_000;

export type BeatKind = "open" | "row" | "step" | "end";

export type Beat = { kind: BeatKind; step: number; startMs: number; durationMs: number };

export type Timeline = { beats: Beat[]; totalMs: number };

function words(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function holdMs(say: string): number {
  return Math.max(MIN_HOLD_MS, HOLD_BASE_MS + HOLD_PER_WORD_MS * words(say));
}

export function buildTimeline(record: Pick<SimpleSceneRecord, "scene">): Timeline {
  const steps = record.scene.steps;
  const holds = steps.map((step) => holdMs(step.say));
  const fixed = OPEN_MS + ROW_MS + END_MS + TRAVEL_MS * steps.length;
  const room = MAX_TOTAL_MS - fixed;
  const wanted = holds.reduce((sum, value) => sum + value, 0);
  const target = Math.min(Math.max(wanted, MIN_TOTAL_MS - fixed), room);
  const scaled = steps.length > 0 ? holds.map((value) => Math.round((value * target) / wanted)) : holds;
  const beats: Beat[] = [];
  let cursor = 0;
  const push = (kind: BeatKind, step: number, durationMs: number) => {
    beats.push({ kind, step, startMs: cursor, durationMs });
    cursor += durationMs;
  };
  push("open", 0, OPEN_MS);
  push("row", 0, ROW_MS);
  for (let index = 0; index < steps.length; index += 1) {
    push("step", index, TRAVEL_MS + scaled[index]!);
  }
  push("end", steps.length - 1, END_MS);
  return { beats, totalMs: cursor };
}

export function beatAt(beats: Beat[], tMs: number): Beat {
  for (const beat of beats) {
    if (tMs < beat.startMs + beat.durationMs) return beat;
  }
  return beats[beats.length - 1]!;
}

export function stepStateAt(beats: Beat[], tMs: number): { step: number; t: number } {
  const beat = beatAt(beats, tMs);
  if (beat.kind !== "step") return { step: beat.step, t: 1 };
  const local = tMs - beat.startMs;
  return { step: beat.step, t: Math.min(1, local / TRAVEL_MS) };
}
