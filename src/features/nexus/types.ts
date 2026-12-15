import type { NexusEvent } from "@/contracts";

export type AnalysisStatus = "idle" | "running" | "done" | "error";

export type AnalysisProgress = { message: string; done: number; total: number };

export type AnalysisState = {
  events: NexusEvent[];
  progress: AnalysisProgress | null;
  status: AnalysisStatus;
  error: string | null;
  sha: string | null;
};

export type ModelTotals = { model: string; calls: number };
