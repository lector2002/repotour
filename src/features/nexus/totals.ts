import type { NexusEvent } from "@/contracts";
import type { ModelTotals } from "./types";

export type Totals = {
  calls: number;
  promptTokens: number;
  completionTokens: number;
  startedAt: number | null;
  endedAt: number | null;
  recorded: boolean;
};

export function isModelEvent(event: NexusEvent): boolean {
  return event.stage !== "ingest" && event.status === "done";
}

export function computeTotals(events: NexusEvent[]): Totals {
  const totals: Totals = {
    calls: 0,
    promptTokens: 0,
    completionTokens: 0,
    startedAt: null,
    endedAt: null,
    recorded: false,
  };

  for (const event of events) {
    if (event.recorded) totals.recorded = true;
    if (event.stage === "ingest") continue;
    totals.startedAt = totals.startedAt === null ? event.startedAt : Math.min(totals.startedAt, event.startedAt);
    if (!isModelEvent(event)) continue;
    totals.calls += 1;
    totals.promptTokens += event.promptTokens ?? 0;
    totals.completionTokens += event.completionTokens ?? 0;
    const end = event.startedAt + (event.ms ?? 0);
    totals.endedAt = totals.endedAt === null ? end : Math.max(totals.endedAt, end);
  }

  return totals;
}

export function modelCounts(events: NexusEvent[]): ModelTotals[] {
  const counts = new Map<string, number>();
  for (const event of events) {
    if (!isModelEvent(event) || !event.model) continue;
    counts.set(event.model, (counts.get(event.model) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([model, calls]) => ({ model, calls }))
    .sort((a, b) => b.calls - a.calls || a.model.localeCompare(b.model));
}

export function formatTokens(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}m`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return String(value);
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)} s`;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  return `${minutes}m ${String(rest).padStart(2, "0")}s`;
}

export function elapsedMs(totals: Totals, now: number): number {
  if (totals.startedAt === null) return 0;
  return Math.max(0, (totals.endedAt ?? now) - totals.startedAt);
}
