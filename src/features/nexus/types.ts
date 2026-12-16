import type { AnalysisErrorKind, NexusEvent } from "@/contracts";

export type AnalysisStatus = "idle" | "running" | "reconnecting" | "done" | "error";

export type AnalysisProgress = { message: string; done: number; total: number };

export type AnalysisState = {
  events: NexusEvent[];
  progress: AnalysisProgress | null;
  status: AnalysisStatus;
  error: string | null;
  errorKind: AnalysisErrorKind | null;
  sha: string | null;
};

export type ModelTotals = { model: string; provider?: string; calls: number };
