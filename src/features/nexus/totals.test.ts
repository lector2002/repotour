import { describe, expect, it } from "vitest";
import type { NexusEvent } from "@/contracts";
import { computeTotals, elapsedMs, formatDuration, formatTokens, modelCounts } from "./totals";

function event(partial: Partial<NexusEvent> & Pick<NexusEvent, "stage" | "status">): NexusEvent {
  return {
    id: partial.id ?? Math.random().toString(36).slice(2),
    label: partial.label ?? "x",
    startedAt: partial.startedAt ?? 0,
    recorded: partial.recorded ?? false,
    ...partial,
  };
}

const done = (model: string, tokens: number, startedAt: number, ms: number): NexusEvent =>
  event({ stage: "file", status: "done", model, promptTokens: tokens, completionTokens: 10, startedAt, ms });

describe("computeTotals", () => {
  it("counts only finished model calls", () => {
    const totals = computeTotals([
      event({ stage: "ingest", status: "done", ms: 120, startedAt: 1000 }),
      done("m/a", 100, 1100, 50),
      done("m/b", 300, 1200, 70),
      event({ stage: "file", status: "running", startedAt: 1300 }),
      event({ stage: "file", status: "retry", startedAt: 1300 }),
      event({ stage: "file", status: "error", startedAt: 1400, ms: 20 }),
    ]);
    expect(totals.calls).toBe(2);
    expect(totals.promptTokens).toBe(400);
    expect(totals.completionTokens).toBe(20);
    expect(totals.startedAt).toBe(1100);
    expect(totals.endedAt).toBe(1270);
  });

  it("marks a recorded run", () => {
    const totals = computeTotals([event({ stage: "file", status: "done", recorded: true })]);
    expect(totals.recorded).toBe(true);
  });
});

describe("modelCounts", () => {
  it("counts calls per routed model, busiest first", () => {
    const counts = modelCounts([
      done("z/model", 1, 0, 1),
      done("a/model", 1, 0, 1),
      done("a/model", 1, 0, 1),
      event({ stage: "file", status: "running" }),
    ]);
    expect(counts).toEqual([
      { model: "a/model", calls: 2 },
      { model: "z/model", calls: 1 },
    ]);
  });
});

describe("formatting", () => {
  it("shortens token counts", () => {
    expect(formatTokens(940)).toBe("940");
    expect(formatTokens(12_340)).toBe("12.3k");
    expect(formatTokens(2_400_000)).toBe("2.4m");
  });

  it("formats durations", () => {
    expect(formatDuration(420)).toBe("420 ms");
    expect(formatDuration(4300)).toBe("4.3 s");
    expect(formatDuration(75_000)).toBe("1m 15s");
  });

  it("uses the live clock while running and the last end when finished", () => {
    expect(elapsedMs({ calls: 0, promptTokens: 0, completionTokens: 0, startedAt: 100, endedAt: null, recorded: false }, 900)).toBe(800);
    expect(elapsedMs({ calls: 0, promptTokens: 0, completionTokens: 0, startedAt: 100, endedAt: 500, recorded: false }, 900)).toBe(400);
  });
});
