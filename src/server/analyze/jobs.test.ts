import { afterEach, describe, expect, it, vi } from "vitest";
import type { NexusEvent } from "@/contracts";
import { acquireJob, Job, releaseJob, STALL_MESSAGE, STALL_TIMEOUT_MS, type JobMessage } from "./jobs";

const event: NexusEvent = {
  id: "e1",
  stage: "file",
  label: "src/a.ts",
  status: "done",
  startedAt: 1,
  recorded: false,
};

describe("Job", () => {
  it("replays past messages to a late subscriber", () => {
    const job = new Job("a/b");
    job.publish({ type: "nexus", event });
    const seen: JobMessage[] = [];
    job.subscribe((message) => seen.push(message));
    expect(seen).toEqual([{ type: "nexus", event }]);
  });

  it("streams to live subscribers and stops after done", () => {
    const job = new Job("a/b");
    const seen: JobMessage[] = [];
    job.subscribe((message) => seen.push(message));
    job.publish({ type: "progress", message: "x", done: 1, total: 2 });
    job.finish("abc");
    job.publish({ type: "progress", message: "late", done: 2, total: 2 });
    expect(seen.map((message) => message.type)).toEqual(["progress", "done"]);
    expect(job.status).toBe("done");
  });

  it("replays a finished job in full to a new subscriber", () => {
    const job = new Job("a/b");
    job.publish({ type: "nexus", event });
    job.fail("Analysis failed.");
    const seen: JobMessage[] = [];
    job.subscribe((message) => seen.push(message));
    expect(seen.map((message) => message.type)).toEqual(["nexus", "error"]);
  });
});

describe("acquireJob", () => {
  it("hands a running job to a second request", () => {
    const first = acquireJob("owner/repo-one");
    const second = acquireJob("owner/repo-one");
    expect(second.created).toBe(false);
    expect(second.job).toBe(first.job);
  });

  it("starts a fresh job once the previous one settled", () => {
    const first = acquireJob("owner/repo-two");
    first.job.finish("sha");
    const second = acquireJob("owner/repo-two");
    expect(second.created).toBe(true);
    expect(second.job).not.toBe(first.job);
  });

  it("does not block the next request with a failed job", () => {
    const first = acquireJob("owner/repo-failed");
    const seen: JobMessage[] = [];
    first.job.subscribe((message) => seen.push(message));
    first.job.fail("Analysis failed.");
    const second = acquireJob("owner/repo-failed");
    expect(second.created).toBe(true);
    expect(second.job).not.toBe(first.job);
    expect(seen.map((message) => message.type)).toEqual(["error"]);
    releaseJob(second.job);
  });
});

describe("watchdog", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("fails and replaces a stalled job", () => {
    vi.useFakeTimers();
    const first = acquireJob("owner/repo-stalled");
    const seen: JobMessage[] = [];
    first.job.subscribe((message) => seen.push(message));

    vi.advanceTimersByTime(STALL_TIMEOUT_MS + 15_000);

    expect(first.job.status).toBe("error");
    expect(seen.at(-1)).toEqual({ type: "error", message: STALL_MESSAGE, kind: "other" });
    const second = acquireJob("owner/repo-stalled");
    expect(second.created).toBe(true);
    expect(second.job).not.toBe(first.job);
    releaseJob(second.job);
  });

  it("keeps a job alive while it publishes", () => {
    vi.useFakeTimers();
    const { job } = acquireJob("owner/repo-busy");
    vi.advanceTimersByTime(STALL_TIMEOUT_MS - 20_000);
    job.publish({ type: "nexus", event });
    vi.advanceTimersByTime(STALL_TIMEOUT_MS - 20_000);
    expect(job.status).toBe("running");
    job.finish("sha");
    expect(job.status).toBe("done");
  });
});
