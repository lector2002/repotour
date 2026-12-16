import { describe, expect, it } from "vitest";
import { ACTIVE_SCALE, CAPTION, captionRect, inside, overlaps, scaledRect, SAFE, tileRects, travellerCenter, travellerRect, type Rect } from "./geometry";
import { frameAt } from "./motion";
import type { FlatPlan } from "./plan";
import { buildFlatTimeline } from "./timeline";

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

const worstCaption = captionRect(3, CAPTION.sizes[1]!);

describe("frame layout", () => {
  it("keeps every visible thing inside the 8% safe area with nothing overlapping, at every sampled moment", () => {
    for (let count = 1; count <= 5; count += 1) {
      const timeline = buildFlatTimeline(plan(count));
      const rects = tileRects(count);
      for (let t = 0; t <= timeline.totalMs; t += 125) {
        const frame = frameAt(timeline, count, t);
        const boxes: { name: string; rect: Rect }[] = [];
        if (frame.rowAlpha > 0.01) {
          frame.tiles.forEach((state, index) => boxes.push({ name: `tile ${index}`, rect: scaledRect(rects[index]!, 1 + (ACTIVE_SCALE - 1) * state.focus) }));
          if (frame.traveller.alpha > 0.01) boxes.push({ name: "traveller", rect: travellerRect(travellerCenter(rects, frame.traveller.position)) });
        }
        if (frame.captionAlpha > 0.01) boxes.push({ name: "caption", rect: worstCaption });
        for (const box of boxes) expect(inside(box.rect, SAFE), `${count} tiles, ${box.name} at ${t} ms`).toBe(true);
        for (let a = 0; a < boxes.length; a += 1) {
          for (let b = a + 1; b < boxes.length; b += 1) {
            expect(overlaps(boxes[a]!.rect, boxes[b]!.rect), `${count} tiles, ${boxes[a]!.name} and ${boxes[b]!.name} at ${t} ms`).toBe(false);
          }
        }
      }
    }
  });

  it("puts the tiles in one straight row, left to right", () => {
    const rects = tileRects(5);
    rects.slice(1).forEach((rect, index) => {
      expect(rect.y).toBe(rects[0]!.y);
      expect(rect.x).toBeGreaterThan(rects[index]!.x + rects[index]!.width);
    });
  });

  it("lights only the current tile in a step scene and dims the others", () => {
    const timeline = buildFlatTimeline(plan(4));
    const scene = timeline.scenes.find((entry) => entry.kind === "tile" && entry.tile === 2)!;
    const frame = frameAt(timeline, 4, scene.startMs + scene.durationMs / 2);
    expect(frame.tiles.map((tile) => tile.lit)).toEqual([0, 0, 1, 0]);
    expect(frame.tiles.map((tile) => tile.dim)).toEqual([1, 1, 0, 1]);
  });

  it("moves the object once from the first tile to the last in the overview", () => {
    const timeline = buildFlatTimeline(plan(4));
    const scene = timeline.scenes.find((entry) => entry.kind === "overview")!;
    const positions = Array.from({ length: 21 }, (_, step) => frameAt(timeline, 4, scene.startMs + ((scene.durationMs - 1) * step) / 20).traveller.position);
    expect(positions[0]).toBe(0);
    expect(positions.at(-1)).toBe(3);
    positions.slice(1).forEach((value, index) => expect(value).toBeGreaterThanOrEqual(positions[index]!));
  });

  it("lights the whole row in the recap", () => {
    const timeline = buildFlatTimeline(plan(3));
    const scene = timeline.scenes.find((entry) => entry.kind === "recap")!;
    const frame = frameAt(timeline, 3, scene.startMs + scene.durationMs - 500);
    expect(frame.tiles.every((tile) => tile.lit === 1 && tile.dim === 0)).toBe(true);
  });
});
