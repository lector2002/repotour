import type { AnalysisStatus } from "./types";

export const EVENT_SOURCE_CLOSED = 2;

export function nextStatusOnStreamError(readyState: number, current: AnalysisStatus): AnalysisStatus {
  if (current === "done" || current === "error") return current;
  if (readyState === EVENT_SOURCE_CLOSED) return "error";
  return "reconnecting";
}
