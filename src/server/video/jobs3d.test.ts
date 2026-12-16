import { describe, expect, it } from "vitest";
import { createJobMap, jobKey, type JobInput, type ProgressLike } from "./jobs3d";

function deferred() {
  let resolve!: (value: { notice: string | null }) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<{ notice: string | null }>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

async function flush(): Promise<void> {
  await new Promise((done) => setTimeout(done, 0));
}

const base: JobInput = { owner: "acme", repo: "widgets", depth: "beginner", voice: true, origin: "http://127.0.0.1:4000" };

describe("job map", () => {
  it("joins a second request for the same key", () => {
    const calls: JobInput[] = [];
    const jobs = createJobMap(async (input) => {
      calls.push(input);
      return { notice: null };
    });
    const first = jobs.start(base);
    const second = jobs.start({ ...base });
    expect(second.jobId).toBe(first.jobId);
    expect(calls).toHaveLength(1);
    expect(jobKey(base)).toBe("acme/widgets/beginner/voice");
  });

  it("runs one render at a time in queue order", async () => {
    const order: string[] = [];
    const gates = new Map<string, ReturnType<typeof deferred>>();
    const jobs = createJobMap(async (input) => {
      order.push(input.depth);
      const gate = deferred();
      gates.set(input.depth, gate);
      return gate.promise;
    });
    const first = jobs.start(base);
    const second = jobs.start({ ...base, depth: "expert" });
    expect(order).toEqual(["beginner"]);
    expect(jobs.get(second.jobId)?.phase).toBe("script");
    gates.get("beginner")!.resolve({ notice: null });
    await flush();
    expect(order).toEqual(["beginner", "expert"]);
    gates.get("expert")!.resolve({ notice: "The voice could not be made, so this video is silent. Turn on subtitles in the player to read the words." });
    await flush();
    expect(jobs.get(first.jobId)?.phase).toBe("done");
    expect(jobs.get(second.jobId)?.notice).toContain("subtitles");
    expect(jobs.get(second.jobId)?.url).toBe("/api/video-file?owner=acme&repo=widgets&depth=expert&voice=1");
  });

  it("cancels a running job and skips a queued one", async () => {
    const seen: { signal: AbortSignal | null } = { signal: null };
    let started = 0;
    const gates: ReturnType<typeof deferred>[] = [];
    const jobs = createJobMap(async (_input, signal, onProgress) => {
      started += 1;
      seen.signal = signal;
      onProgress({ phase: "frames", done: 1, total: 2 } as ProgressLike);
      const gate = deferred();
      gates.push(gate);
      return gate.promise;
    });
    const running = jobs.start(base);
    const queued = jobs.start({ ...base, depth: "developer" });
    expect(jobs.get(running.jobId)?.phase).toBe("frames");
    expect(jobs.get(running.jobId)?.done).toBe(1);
    expect(jobs.cancel(queued.jobId)).toBe(true);
    expect(jobs.get(queued.jobId)?.error).toBe("canceled");
    expect(jobs.cancel(running.jobId)).toBe(true);
    expect(seen.signal?.aborted).toBe(true);
    gates[0]!.reject(new Error("Render canceled."));
    await flush();
    expect(started).toBe(1);
    expect(jobs.get(running.jobId)?.error).toBe("canceled");
  });
});
