import type { AnalysisErrorKind, NexusEvent } from "@/contracts";

export type JobMessage =
  | { type: "nexus"; event: NexusEvent }
  | { type: "progress"; message: string; done: number; total: number }
  | { type: "done"; sha: string }
  | { type: "error"; message: string; kind: AnalysisErrorKind };

export type JobListener = (message: JobMessage) => void;
export type JobStatus = "running" | "done" | "error";

export const STALL_TIMEOUT_MS = 120_000;
export const STALL_MESSAGE = "Analysis stalled: no progress for 2 minutes. Try again.";

export class Job {
  readonly key: string;
  status: JobStatus = "running";
  sha: string | null = null;
  lastActivityAt = Date.now();
  private readonly messages: JobMessage[] = [];
  private readonly listeners = new Set<JobListener>();
  private watchdog: ReturnType<typeof setInterval> | null = null;

  constructor(key: string) {
    this.key = key;
  }

  publish(message: JobMessage): void {
    if (this.status !== "running") return;
    this.lastActivityAt = Date.now();
    this.push(message);
  }

  touch(): void {
    this.lastActivityAt = Date.now();
  }

  finish(sha: string): void {
    if (this.status !== "running") return;
    this.sha = sha;
    this.status = "done";
    this.push({ type: "done", sha });
    this.stopWatchdog();
    this.listeners.clear();
  }

  fail(message: string, kind: AnalysisErrorKind = "other"): void {
    if (this.status !== "running") return;
    this.status = "error";
    this.push({ type: "error", message, kind });
    this.stopWatchdog();
    this.listeners.clear();
  }

  subscribe(listener: JobListener): () => void {
    for (const message of this.messages) listener(message);
    if (this.status !== "running") return () => {};
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  startWatchdog(onStall: (job: Job) => void, timeoutMs = STALL_TIMEOUT_MS): void {
    this.stopWatchdog();
    const timer = setInterval(() => {
      if (this.status !== "running") return;
      if (Date.now() - this.lastActivityAt < timeoutMs) return;
      this.fail(STALL_MESSAGE);
      onStall(this);
    }, Math.min(15_000, Math.max(1, timeoutMs / 4)));
    timer.unref?.();
    this.watchdog = timer;
  }

  stopWatchdog(): void {
    if (!this.watchdog) return;
    clearInterval(this.watchdog);
    this.watchdog = null;
  }

  private push(message: JobMessage): void {
    this.messages.push(message);
    for (const listener of this.listeners) listener(message);
  }
}

const jobs = new Map<string, Job>();

export function acquireJob(key: string): { job: Job; created: boolean } {
  const existing = jobs.get(key);
  if (existing && existing.status === "running") return { job: existing, created: false };
  const job = new Job(key);
  jobs.set(key, job);
  job.startWatchdog((stalled) => releaseJob(stalled));
  return { job, created: true };
}

export function releaseJob(job: Job): void {
  job.stopWatchdog();
  if (jobs.get(job.key) === job) jobs.delete(job.key);
}
