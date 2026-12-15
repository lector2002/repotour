import { describe, expect, it } from "vitest";
import type { NexusEvent } from "@/contracts";
import { currentStage, fileCountOf, stageCounts } from "./stages";

function event(stage: NexusEvent["stage"]): NexusEvent {
  return { id: stage + Math.random(), stage, label: "x", status: "done", startedAt: 0, recorded: false };
}

describe("currentStage", () => {
  it("starts at read files", () => {
    expect(currentStage([], null, false)).toBe(0);
  });

  it("follows the furthest event stage", () => {
    expect(currentStage([event("ingest"), event("file")], null, false)).toBe(0);
    expect(currentStage([event("file"), event("architecture")], null, false)).toBe(1);
    expect(currentStage([event("architecture"), event("tour")], null, false)).toBe(2);
  });

  it("reads the narration progress message as the last stage", () => {
    expect(
      currentStage([event("architecture")], { message: "Writing narration at two depths", done: 0, total: 3 }, false),
    ).toBe(2);
  });

  it("marks every stage done when the run completes", () => {
    expect(currentStage([], null, true)).toBe(3);
  });
});

describe("stageCounts", () => {
  it("counts summarized files once the file total is known", () => {
    expect(stageCounts(0, { message: "src/a.ts", done: 4, total: 9 }, [])).toEqual({ done: 4, total: 9 });
    expect(stageCounts(0, { message: "Summarizing 9 files", done: 0, total: 9 }, [])).toEqual({ done: 0, total: 9 });
    expect(stageCounts(0, null, [])).toBeNull();
  });

  it("never counts a recorded replay as file progress", () => {
    expect(stageCounts(0, { message: "Replaying recorded run", done: 5, total: 176 }, [])).toBeNull();
  });

  it("counts finished depth calls once the first one lands", () => {
    const progress = { message: "Writing narration at two depths", done: 0, total: 13 };
    expect(stageCounts(2, progress, [])).toBeNull();
    expect(stageCounts(2, progress, [event("depth"), event("depth")])).toEqual({ done: 2, total: 13 });
  });
});

describe("fileCountOf", () => {
  it("reads the file total from file-stage progress only", () => {
    expect(fileCountOf({ message: "Summarizing 63 files", done: 0, total: 63 })).toBe(63);
    expect(fileCountOf({ message: "src/a.ts", done: 1, total: 63 })).toBe(63);
    expect(fileCountOf({ message: "Replaying recorded run", done: 1, total: 176 })).toBeNull();
    expect(fileCountOf({ message: "Writing narration at two depths", done: 0, total: 13 })).toBeNull();
    expect(fileCountOf(null)).toBeNull();
  });
});
