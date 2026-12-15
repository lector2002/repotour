"use client";

import type { NexusEvent } from "@/contracts";
import { currentStage, STAGES, stageCounts } from "./stages";
import type { AnalysisProgress } from "./types";

function Check() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" className="inline size-3.5">
      <path d="m3.5 8.5 3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function StageRail({
  progress,
  events,
  complete,
}: {
  progress: AnalysisProgress | null;
  events: NexusEvent[];
  complete: boolean;
}) {
  const stage = currentStage(events, progress, complete);
  const counts = stageCounts(stage, progress, events);

  return (
    <ol aria-label="Analysis stages" className="flex max-w-md flex-col">
      {STAGES.map((name, index) => {
        const state = index < stage ? "done" : index === stage ? "current" : "future";
        return (
          <li key={name} className="flex items-center gap-4 py-2" data-stage={state}>
            <span
              className={`w-8 shrink-0 border-r pr-2 text-right font-mono text-sm ${
                state === "future" ? "border-border text-tertiary" : "border-text/30 text-text"
              }`}
            >
              {String(index + 1).padStart(2, "0")}
            </span>
            <span className={`flex min-w-0 flex-1 items-baseline justify-between gap-3 ${state === "future" ? "text-tertiary" : "text-text"}`}>
              <span className={state === "done" ? "text-muted" : undefined}>
                {name}
                {state === "done" ? (
                  <span className="ml-1.5 text-muted">
                    <Check />
                  </span>
                ) : null}
              </span>
              {state === "current" ? (
                <span className="flex min-w-0 flex-1 items-center justify-end gap-3">
                  <span className="h-1 w-24 shrink-0 overflow-hidden rounded-full bg-border">
                    <span
                      className="block h-full rounded-full bg-accent"
                      style={{ width: counts && counts.total > 0 ? `${Math.round((counts.done / counts.total) * 100)}%` : "0%" }}
                    />
                  </span>
                  <span className="shrink-0 font-mono text-sm tabular-nums whitespace-nowrap text-muted">
                    {counts
                      ? counts.unit === "calls"
                        ? `${counts.done} / ${counts.total} calls`
                        : `${counts.done} / ${counts.total}`
                      : "Starting…"}
                  </span>
                </span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
