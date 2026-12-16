import type { NexusEvent, NexusStage } from "@/contracts";
import type { AnalysisProgress } from "./types";

export const STAGES = ["Read files", "Map modules", "Write the tour"] as const;

const STAGE_OF_EVENT: Record<NexusStage, number> = {
  ingest: 0,
  file: 0,
  architecture: 1,
  flows: 1,
  tour: 2,
  depth: 2,
  ask: 2,
  video: 2,
};

const REPLAY_MESSAGE = "Replaying recorded run";
const NARRATION_MESSAGE = "Writing narration at two depths";

export type StageCount = { done: number; total: number; unit?: "calls" };

export function currentStage(
  events: NexusEvent[],
  progress: AnalysisProgress | null,
  complete: boolean,
): number {
  if (complete) return STAGES.length;
  if (progress?.message === NARRATION_MESSAGE) return 2;
  let stage = 0;
  for (const event of events) stage = Math.max(stage, STAGE_OF_EVENT[event.stage]);
  return stage;
}

export function stageCounts(
  stage: number,
  progress: AnalysisProgress | null,
  events: NexusEvent[],
): StageCount | null {
  if (progress?.message === REPLAY_MESSAGE && progress.total > 0) {
    return { done: Math.min(progress.done, progress.total), total: progress.total, unit: "calls" };
  }
  if (stage === 0 && progress && progress.total > 0) {
    return { done: Math.min(progress.done, progress.total), total: progress.total };
  }
  if (stage === 2 && progress?.message === NARRATION_MESSAGE && progress.total > 0) {
    const done = events.filter((event) => event.stage === "depth" && event.status === "done").length;
    if (done === 0) return null;
    return { done: Math.min(done, progress.total), total: progress.total };
  }
  return null;
}

const INGEST_FILE_COUNT = /Filter \+ rank (\d+) files/;

function fileCountFromEvents(events: NexusEvent[]): number | null {
  for (const event of events) {
    const match = event.stage === "ingest" ? INGEST_FILE_COUNT.exec(event.label) : null;
    if (match) return Number(match[1]);
  }
  return null;
}

export function fileCountOf(progress: AnalysisProgress | null, events: NexusEvent[] = []): number | null {
  if (!progress) return null;
  if (progress.message === NARRATION_MESSAGE) return fileCountFromEvents(events);
  if (progress.total <= 0) return null;
  if (progress.message === REPLAY_MESSAGE) return null;
  return progress.total;
}

export type KnownFileCount = { key: string; count: number };

export function rememberedFileCount(
  key: string,
  progress: AnalysisProgress | null,
  events: NexusEvent[],
  last: KnownFileCount | null,
): KnownFileCount | null {
  const previous = last && last.key === key ? last : null;
  const fresh = fileCountOf(progress, events);
  if (fresh !== null) return { key, count: fresh };
  return previous;
}

export function stageStatusText(counts: StageCount | null, events: NexusEvent[]): string {
  if (counts) {
    return counts.unit === "calls" ? `${counts.done} / ${counts.total} calls` : `${counts.done} / ${counts.total}`;
  }
  return events.length > 0 ? "Working…" : "Starting…";
}
