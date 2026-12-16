import { describe, expect, it } from "vitest";
import type { FlatPlan } from "./plan";
import { buildFlatTimeline, MAX_TOTAL_MS, MIN_TOTAL_MS, VOICE_LEAD_MS, VOICE_TAIL_MS } from "./timeline";

function plan(tiles: number): FlatPlan {
  return {
    owner: "o",
    repo: "r",
    tagline: "A tool.",
    overview: "Follow it.",
    recap: "That is r.",
    startFile: "a.ts",
    traveller: "envelope",
    tiles: Array.from({ length: tiles }, (_, index) => ({ key: `part-${index}`, label: `T${index}`, icon: "box", caption: `C${index}.` })),
  };
}

function voice(tiles: number, ms: number): Record<string, number> {
  const durations: Record<string, number> = { title: ms, story: ms, recap: ms, summary: ms };
  for (let index = 0; index < tiles; index += 1) durations[`part-${index}`] = ms;
  return durations;
}

describe("buildFlatTimeline", () => {
  it("orders the scenes title, overview, one per tile, recap, end", () => {
    const timeline = buildFlatTimeline(plan(3));
    expect(timeline.scenes.map((scene) => scene.kind)).toEqual(["title", "overview", "tile", "tile", "tile", "recap", "end"]);
    expect(timeline.scenes.filter((scene) => scene.kind === "tile").map((scene) => scene.tile)).toEqual([0, 1, 2]);
  });

  it("places scenes back to back from zero and ends at the total", () => {
    const timeline = buildFlatTimeline(plan(4), voice(4, 3000));
    let cursor = 0;
    for (const scene of timeline.scenes) {
      expect(scene.startMs).toBe(cursor);
      cursor += scene.durationMs;
    }
    expect(timeline.totalMs).toBe(cursor);
  });

  it("stays between 60 and 90 s for 1 to 5 tiles, silent or with short or long voice", () => {
    for (let tiles = 1; tiles <= 5; tiles += 1) {
      for (const durations of [undefined, voice(tiles, 2000), voice(tiles, 6500)]) {
        const total = buildFlatTimeline(plan(tiles), durations).totalMs;
        expect(total).toBeGreaterThanOrEqual(MIN_TOTAL_MS);
        expect(total).toBeLessThanOrEqual(MAX_TOTAL_MS);
      }
    }
  });

  it("starts each spoken line just after its scene starts and leaves room for the whole line", () => {
    const durations = voice(5, 4200);
    const timeline = buildFlatTimeline(plan(5), durations);
    timeline.scenes.forEach((scene, index) => {
      const slot = timeline.slots[index]!;
      expect(slot.key).toBe(scene.key);
      expect(slot.spoken).toBe(true);
      expect(slot.startMs).toBe(scene.startMs + VOICE_LEAD_MS);
      expect(slot.durationMs).toBeGreaterThanOrEqual(durations[scene.key]! + VOICE_TAIL_MS);
    });
  });

  it("marks scenes without a voice line as silent", () => {
    const timeline = buildFlatTimeline(plan(2), { title: 2500 });
    expect(timeline.slots.filter((slot) => slot.spoken).map((slot) => slot.key)).toEqual(["title"]);
  });
});
