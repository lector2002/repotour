import { describe, expect, it } from "vitest";
import type { NexusEvent } from "@/contracts";
import { dedupeEvents } from "./events";

function event(overrides: Partial<NexusEvent>): NexusEvent {
  return {
    id: "call-1",
    stage: "file",
    label: "src/a.ts",
    status: "running",
    startedAt: 1,
    recorded: false,
    ...overrides,
  };
}

describe("dedupeEvents", () => {
  it("keeps the last event per id so rows have unique keys", () => {
    const running = event({});
    const done = event({ status: "done", model: "routed/model", ms: 20 });
    expect(dedupeEvents([running, done])).toEqual([done]);
  });

  it("keeps distinct ids in order", () => {
    const first = event({ id: "a" });
    const second = event({ id: "b" });
    expect(dedupeEvents([first, second, { ...first, status: "done" }]).map((entry) => entry.id)).toEqual(["a", "b"]);
  });
});
