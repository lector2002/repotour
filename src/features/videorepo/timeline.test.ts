import { describe, expect, it } from "vitest";
import type { SimpleScene, SimpleSceneRecord } from "@/contracts";
import { beatAt, buildTimeline, holdMs, stepStateAt, TRAVEL_MS } from "./timeline";

function station(id: string, index: number, kind = "worker") {
  return { id, name: `Part ${index}`, sentence: "Does its part.", kind, module: "core" };
}

function words(n: number): string {
  return Array.from({ length: n }, (_, index) => `word${index}`).join(" ");
}

function scene(stepCount: number, stationCount: number, say: string): SimpleScene {
  const ids = Array.from({ length: stationCount }, (_, index) => `s${index}`);
  const kinds = ["person", "entry", "router", "checker", "worker", "helper", "storage"];
  const stations = ids.map((id, index) => station(id, index, kinds[index % kinds.length]));
  const steps = Array.from({ length: stepCount }, (_, index) => ({
    station: ids[index % stationCount]!,
    say,
    carrying: "a request",
    file: "index.js",
    state: [{ name: "Status", value: "200" }],
  }));
  const uniqueSteps = steps.filter((step, index) => index === 0 || step.station !== steps[index - 1]!.station);
  while (uniqueSteps.length < stepCount) {
    for (let index = 1; index < uniqueSteps.length && uniqueSteps.length < stepCount; index += 1) {
      uniqueSteps.splice(index, 0, { ...uniqueSteps[uniqueSteps.length - 1]!, station: ids[(uniqueSteps.length + 1) % stationCount]! });
    }
  }
  return { title: "A scene", ball: "a request", stations, steps: uniqueSteps.slice(0, stepCount) };
}

function record(stepCount: number, stationCount: number, say: string): Pick<SimpleSceneRecord, "scene"> {
  return { scene: scene(stepCount, stationCount, say) };
}

describe("holdMs", () => {
  it("grows with words and never goes under 3 s", () => {
    expect(holdMs(words(3))).toBe(3000);
    expect(holdMs(words(14))).toBe(5800);
  });
});

describe("buildTimeline", () => {
  for (const steps of [5, 6, 7]) {
    for (const [label, say] of [
      ["14-word sentences", words(14)],
      ["3-word sentences", words(3)],
    ] as const) {
      it(`is 30 to 60 s for ${steps} steps with ${label}`, () => {
        const timeline = buildTimeline(record(steps, Math.min(6, steps), say));
        expect(timeline.totalMs).toBeGreaterThanOrEqual(30_000);
        expect(timeline.totalMs).toBeLessThanOrEqual(60_000);
        expect(timeline.beats).toHaveLength(steps + 3);
        expect(timeline.beats[0]!.kind).toBe("open");
        expect(timeline.beats[1]!.kind).toBe("row");
        expect(timeline.beats[timeline.beats.length - 1]!.kind).toBe("end");
      });
    }
  }

  it("clamps the hold when 7 steps of 14 words would run past 60 s", () => {
    const timeline = buildTimeline(record(7, 6, words(14)));
    expect(timeline.totalMs).toBeLessThanOrEqual(60_000);
  });

  it("stretches the hold when short sentences would land under 30 s", () => {
    const timeline = buildTimeline(record(5, 2, words(3)));
    expect(timeline.totalMs).toBeGreaterThanOrEqual(30_000);
  });
});

describe("beatAt and stepStateAt", () => {
  const timeline = buildTimeline(record(5, 2, words(8)));

  it("finds the beat at each time", () => {
    expect(beatAt(timeline.beats, 0).kind).toBe("open");
    expect(beatAt(timeline.beats, timeline.totalMs - 1).kind).toBe("end");
  });

  it("walks the travel then holds at t = 1", () => {
    const stepBeat = timeline.beats.find((beat) => beat.kind === "step")!;
    const start = stepBeat.startMs;
    expect(stepStateAt(timeline.beats, start + 10).t).toBeGreaterThan(0);
    expect(stepStateAt(timeline.beats, start + TRAVEL_MS / 2).t).toBeCloseTo(0.5, 5);
    expect(stepStateAt(timeline.beats, start + TRAVEL_MS).t).toBe(1);
    expect(stepStateAt(timeline.beats, start + TRAVEL_MS + 500).t).toBe(1);
    const step = stepStateAt(timeline.beats, start + 10).step;
    expect(step).toBe(stepBeat.step);
  });

  it("maps the row beat to step 0 at rest", () => {
    const row = timeline.beats.find((beat) => beat.kind === "row")!;
    expect(stepStateAt(timeline.beats, row.startMs + 100)).toEqual({ step: 0, t: 1 });
  });
});
