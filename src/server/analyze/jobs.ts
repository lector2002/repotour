import type { NexusEvent } from "@/contracts";

export type JobMessage =
  | { type: "nexus"; event: NexusEvent }
  | { type: "progress"; message: string; done: number; total: number }
  | { type: "done"; sha: string }
  | { type: "error"; message: string };

export type JobListener = (message: JobMessage) => void;
export type JobStatus = "running" | "done" | "error";

export class Job {
  readonly key: string;
  status: JobStatus = "running";
  sha: string | null = null;
  private readonly messages: JobMessage[] = [];
  private readonly listeners = new Set<JobListener>();

  constructor(key: string) {
    this.key = key;
  }

  publish(message: JobMessage): void {
    if (this.status !== "running") return;
    this.push(message);
  }

  finish(sha: string): void {
    if (this.status !== "running") return;
    this.sha = sha;
    this.status = "done";
    this.push({ type: "done", sha });
    this.listeners.clear();
  }

  fail(message: string): void {
    if (this.status !== "running") return;
    this.status = "error";
    this.push({ type: "error", message });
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
  return { job, created: true };
}

export function releaseJob(job: Job): void {
  if (jobs.get(job.key) === job) jobs.delete(job.key);
}
