import { describe, expect, it } from "vitest";
import type { TourSpec } from "@/contracts";
import {
  INTRO_MS,
  MAX_STEPS,
  MAX_TOTAL_MS,
  MIN_TOTAL_MS,
  OUTRO_MS,
  buildTimeline,
  countWords,
  narrationForStep,
  pickStepIndexes,
  segmentAt,
  stepDurationMs,
} from "./timeline";

function makeSpec(stepCount: number, wordsPerStep: number): TourSpec {
  const narration = (n: number) => Array.from({ length: n }, () => "word").join(" ");
  return {
    version: 1,
    meta: {
      source: "github",
      owner: "acme",
      repo: "widgets",
      sha: "abc1234",
      branch: "main",
      fileCount: 10,
      totalFiles: 10,
      fetchedAt: 0,
    },
    overview: "A small repo for widgets.",
    modules: [{ id: "core", name: "Core", description: "Core.", files: ["src/core.ts"] }],
    moduleEdges: [],
    flows: [],
    steps: Array.from({ length: stepCount }, (_, index) => ({
      id: `step-${index}`,
      title: `Step ${index}`,
      moduleId: "core",
      file: "src/core.ts",
      lines: [1, 2] as [number, number],
      narration: {
        beginner: narration(wordsPerStep),
        developer: narration(wordsPerStep),
        expert: narration(wordsPerStep),
      },
    })),
    files: [],
  };
}

describe("stepDurationMs", () => {
  it("clamps word estimates between 5 and 9 seconds", () => {
    expect(stepDurationMs("one two")).toBe(5000);
    expect(stepDurationMs(Array.from({ length: 60 }, () => "w").join(" "))).toBe(9000);
    expect(stepDurationMs(Array.from({ length: 19 }, () => "w").join(" "))).toBe(7037);
  });
});

describe("countWords", () => {
  it("counts words and ignores blank text", () => {
    expect(countWords("  a b   c ")).toBe(3);
    expect(countWords("   ")).toBe(0);
  });
});

describe("narrationForStep", () => {
  it("strips inline Markdown markers from the chosen depth", () => {
    const step = {
      id: "s",
      title: "Step",
      moduleId: "core",
      file: "src/core.ts",
      lines: [1, 2] as [number, number],
      narration: {
        beginner: "Plain beginner.",
        developer: "Call `Object.defineProperty` and **bold** here.",
        expert: "Expert.",
      },
    };
    expect(narrationForStep(step, "developer")).toBe("Call Object.defineProperty and bold here.");
  });
});

describe("pickStepIndexes", () => {
  it("keeps every step when there are few and spreads the rest evenly", () => {
    expect(pickStepIndexes(3)).toEqual([0, 1, 2]);
    expect(pickStepIndexes(20)).toHaveLength(MAX_STEPS);
    expect(pickStepIndexes(20)).toEqual([0, 2, 4, 6, 8, 11, 13, 15, 17, 19]);
    expect(pickStepIndexes(0)).toEqual([]);
  });
});

describe("buildTimeline", () => {
  it("keeps a 60 to 90 second window for a large tour", () => {
    const timeline = buildTimeline(makeSpec(24, 20), "developer");
    expect(timeline.segments[0]?.kind).toBe("intro");
    expect(timeline.segments[0]?.durationMs).toBe(INTRO_MS);
    expect(timeline.segments.at(-1)?.kind).toBe("outro");
    expect(timeline.segments.at(-1)?.durationMs).toBe(OUTRO_MS);
    expect(timeline.segments.filter((segment) => segment.kind === "step")).toHaveLength(MAX_STEPS);
    expect(timeline.totalMs).toBeGreaterThanOrEqual(MIN_TOTAL_MS);
    expect(timeline.totalMs).toBeLessThanOrEqual(MAX_TOTAL_MS);
  });

  it("stretches a short tour to the 60 second floor", () => {
    const timeline = buildTimeline(makeSpec(3, 4), "beginner");
    expect(timeline.totalMs).toBe(MIN_TOTAL_MS);
    const steps = timeline.segments.filter((segment) => segment.kind === "step");
    expect(steps.every((segment) => segment.durationMs > 0)).toBe(true);
  });

  it("places segments contiguously from zero", () => {
    const timeline = buildTimeline(makeSpec(8, 16), "expert");
    let cursor = 0;
    for (const segment of timeline.segments) {
      expect(segment.startMs).toBe(cursor);
      cursor += segment.durationMs;
    }
    expect(cursor).toBe(timeline.totalMs);
  });
});

describe("segmentAt", () => {
  const timeline = buildTimeline(makeSpec(6, 16), "developer");

  it("finds the intro, a middle step and the outro", () => {
    expect(segmentAt(timeline, 0).segment.kind).toBe("intro");
    expect(segmentAt(timeline, 1500).progress).toBeCloseTo(1500 / INTRO_MS, 5);

    const midStep = timeline.segments.find((segment) => segment.kind === "step" && segment.position === 3);
    if (!midStep) throw new Error("missing segment");
    const point = segmentAt(timeline, midStep.startMs + midStep.durationMs / 2);
    expect(point.segment.position).toBe(midStep.position);
    expect(point.progress).toBeCloseTo(0.5, 2);

    expect(segmentAt(timeline, timeline.totalMs).segment.kind).toBe("outro");
    expect(segmentAt(timeline, timeline.totalMs + 5000).segment.kind).toBe("outro");
    expect(segmentAt(timeline, -100).segment.kind).toBe("intro");
  });
});
