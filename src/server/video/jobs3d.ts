import { randomUUID } from "node:crypto";
import type { Depth } from "@/features/player/types";

export type JobPhase = "script" | "voice" | "stage" | "frames" | "encode" | "done" | "error";

export type JobStatus = {
  phase: JobPhase;
  done: number;
  total: number;
  notice?: string;
  url?: string;
  error?: string;
};

export type JobInput = { owner: string; repo: string; depth: Depth; voice: boolean; origin: string };

export type ProgressLike =
  | { phase: "script" | "voice" | "stage" | "encode" | "done" }
  | { phase: "frames"; done: number; total: number };

type Job = {
  key: string;
  jobId: string;
  input: JobInput;
  status: JobStatus;
  controller: AbortController;
  finishedAt: number | null;
  listeners: Set<() => void>;
};

const KEEP_MS = 30 * 60 * 1000;

export function jobKey(input: { owner: string; repo: string; depth: Depth; voice: boolean }): string {
  return `${input.owner}/${input.repo}/${input.depth}/${input.voice ? "voice" : "novoice"}`;
}

export function jobVideoUrl(input: JobInput): string {
  const params = new URLSearchParams({
    owner: input.owner,
    repo: input.repo,
    depth: input.depth,
    voice: input.voice ? "1" : "0",
  });
  return `/api/video-file?${params.toString()}`;
}

export type JobRunner = (
  input: JobInput,
  signal: AbortSignal,
  onProgress: (event: ProgressLike) => void,
) => Promise<{ notice: string | null }>;

export function createJobMap(run: JobRunner) {
  const jobs = new Map<string, Job>();
  const byId = new Map<string, Job>();
  const queue: Job[] = [];
  let running = false;

  const notify = (job: Job) => {
    for (const listener of job.listeners) listener();
  };

  const sweep = () => {
    const now = Date.now();
    for (const [key, job] of jobs) {
      if (job.finishedAt !== null && now - job.finishedAt > KEEP_MS) {
        jobs.delete(key);
        byId.delete(job.jobId);
      }
    }
  };

  const finish = (job: Job, status: JobStatus) => {
    job.status = status;
    job.finishedAt = Date.now();
    notify(job);
    job.listeners.clear();
  };

  const pump = () => {
    if (running) return;
    const next = queue.shift();
    if (!next) return;
    running = true;
    next.status = { phase: "script", done: 0, total: 0 };
    notify(next);
    const onProgress = (event: ProgressLike) => {
      if (next.controller.signal.aborted || next.finishedAt !== null) return;
      if (event.phase === "done") return;
      next.status =
        event.phase === "frames"
          ? { phase: "frames", done: event.done, total: event.total }
          : { phase: event.phase, done: next.status.done, total: next.status.total };
      notify(next);
    };
    run(next.input, next.controller.signal, onProgress)
      .then((result) => {
        if (next.controller.signal.aborted) return;
        finish(next, {
          phase: "done",
          done: next.status.done,
          total: next.status.total,
          url: jobVideoUrl(next.input),
          ...(result.notice ? { notice: result.notice } : {}),
        });
      })
      .catch((error: unknown) => {
        if (next.controller.signal.aborted) {
          finish(next, { phase: "error", done: 0, total: 0, error: "canceled" });
          return;
        }
        finish(next, {
          phase: "error",
          done: next.status.done,
          total: next.status.total,
          error: error instanceof Error ? error.message : "The render failed.",
        });
      })
      .finally(() => {
        running = false;
        pump();
      });
  };

  const start = (input: JobInput): { jobId: string } => {
    sweep();
    const key = jobKey(input);
    const existing = jobs.get(key);
    if (existing && existing.finishedAt === null) return { jobId: existing.jobId };
    const job: Job = {
      key,
      jobId: randomUUID(),
      input,
      status: { phase: "script", done: 0, total: 0 },
      controller: new AbortController(),
      finishedAt: null,
      listeners: new Set(),
    };
    jobs.set(key, job);
    byId.set(job.jobId, job);
    queue.push(job);
    pump();
    return { jobId: job.jobId };
  };

  const get = (id: string): JobStatus | null => {
    sweep();
    const job = byId.get(id);
    return job ? { ...job.status } : null;
  };

  const cancel = (id: string): boolean => {
    const job = byId.get(id);
    if (!job) return false;
    if (job.finishedAt !== null) return true;
    const queued = queue.indexOf(job);
    if (queued >= 0) {
      queue.splice(queued, 1);
      finish(job, { phase: "error", done: 0, total: 0, error: "canceled" });
      return true;
    }
    job.controller.abort();
    return true;
  };

  return { start, get, cancel, jobKey };
}

export async function defaultRun(input: JobInput, signal: AbortSignal, onProgress: (event: ProgressLike) => void) {
  const { renderVideo } = await import("./render3d");
  return renderVideo({ ...input, signal, onProgress });
}

export const videoJobs = createJobMap(defaultRun);
