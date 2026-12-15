import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JobMessage } from "./jobs";
import type { NexusEvent, RepoMeta } from "@/contracts";

const readEvents = vi.fn();

vi.mock("./store", async () => {
  const actual = await vi.importActual<typeof import("./store")>("./store");
  return { ...actual, readEvents };
});

const { replay, replayGap, settledEvents } = await import("./pipeline");
const { Job } = await import("./jobs");

const meta: RepoMeta = {
  source: "github",
  owner: "expressjs",
  repo: "express",
  sha: "abc123",
  branch: "main",
  fileCount: 400,
  totalFiles: 900,
  fetchedAt: 1,
};

function storedEvent(index: number, status: NexusEvent["status"] = "done"): NexusEvent {
  return {
    id: `event-${index}`,
    stage: index < 3 ? "ingest" : "file",
    label: `src/file-${index}.ts`,
    status,
    startedAt: 1000 + index,
    recorded: false,
  };
}

function collect(job: InstanceType<typeof Job>): NexusEvent[] {
  const events: NexusEvent[] = [];
  job.subscribe((message: JobMessage) => {
    if (message.type === "nexus") events.push(message.event);
  });
  return events;
}

beforeEach(() => {
  readEvents.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("replay", () => {
  it("publishes all 450 settled events of a 450-event store", async () => {
    vi.useFakeTimers();
    readEvents.mockResolvedValue(Array.from({ length: 450 }, (_, index) => storedEvent(index)));
    const job = new Job("expressjs/express");
    const events = collect(job);

    const pending = replay(job, meta);
    await vi.runAllTimersAsync();
    await pending;

    expect(events).toHaveLength(450);
    expect(events.map((event) => event.id)).toEqual(Array.from({ length: 450 }, (_, index) => `event-${index}`));
    expect(events.every((event) => event.recorded)).toBe(true);
    expect(job.status).toBe("done");
  });

  it("skips running and retry events and keeps the rest", () => {
    const stored = [storedEvent(0), storedEvent(1, "running"), storedEvent(2, "retry"), storedEvent(3)];
    expect(settledEvents(stored).map((event) => event.id)).toEqual(["event-0", "event-3"]);
  });

  it("keeps one settled event per id, the last one", () => {
    const running = { ...storedEvent(7, "running"), id: "call-7" };
    const done = { ...storedEvent(7), id: "call-7", model: "routed/model", ms: 12 };
    const again = { ...storedEvent(7), id: "call-7", model: "routed/model", ms: 34 };
    expect(settledEvents([running, done, again])).toEqual([again]);
    expect(settledEvents([storedEvent(0), storedEvent(0)])).toHaveLength(1);
  });
});

describe("replayGap", () => {
  it("spreads 450 events over about 5 s and stays within 4-40 ms", () => {
    expect(replayGap(450)).toBe(11);
    expect(replayGap(1)).toBe(40);
    expect(replayGap(1000)).toBe(5);
    expect(replayGap(5000)).toBe(4);
    expect(replayGap(0)).toBe(4);
  });
});
