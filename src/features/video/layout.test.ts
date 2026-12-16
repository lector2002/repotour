import { describe, expect, it } from "vitest";
import {
  buildScenes,
  buildTimeline,
  codeWindow,
  fitsFrame,
  gridFor,
  GRID_BOTTOM,
  GRID_TOP,
  MARGIN,
  MAX_TOTAL_MS,
  PART_APPEAR_MS,
  VOICE_GAP_MS,
  arrowsFor,
  orderParts,
  pillPosition,
  snakeOrder,
  summaryLayout,
  wrapLabel,
} from "./layout";

function overlaps(a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

describe("snakeOrder", () => {
  it("goes left to right on row 1 and right to left on row 2", () => {
    expect(snakeOrder(1)).toEqual([{ row: 0, col: 0 }]);
    expect(snakeOrder(4)).toEqual([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 2 },
      { row: 0, col: 3 },
    ]);
    expect(snakeOrder(5)).toEqual([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 2 },
      { row: 1, col: 2 },
      { row: 1, col: 1 },
    ]);
    expect(snakeOrder(7)).toEqual([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 2 },
      { row: 0, col: 3 },
      { row: 1, col: 3 },
      { row: 1, col: 2 },
      { row: 1, col: 1 },
    ]);
  });
});

describe("gridFor", () => {
  it("places every card inside the frame with 96 px margins, between y 120 and 880, with no overlap", () => {
    for (let count = 1; count <= 7; count += 1) {
      const boxes = gridFor(count);
      expect(boxes).toHaveLength(count);
      for (const box of boxes) {
        expect(fitsFrame(box)).toBe(true);
        expect(box.x).toBeGreaterThanOrEqual(MARGIN);
        expect(box.x + box.width).toBeLessThanOrEqual(1920 - MARGIN);
        expect(box.y).toBeGreaterThanOrEqual(GRID_TOP);
        expect(box.y + box.height).toBeLessThanOrEqual(GRID_BOTTOM);
      }
      for (let a = 0; a < boxes.length; a += 1) {
        for (let b = a + 1; b < boxes.length; b += 1) {
          expect(overlaps(boxes[a]!, boxes[b]!)).toBe(false);
        }
      }
    }
  });

  it("fills the frame width with cards at most 400 px tall, centred between y 120 and 880", () => {
    for (let count = 1; count <= 7; count += 1) {
      const boxes = gridFor(count);
      const top = Math.min(...boxes.map((box) => box.y));
      const bottom = Math.max(...boxes.map((box) => box.y + box.height));
      expect(GRID_TOP - top).toBeLessThanOrEqual(1);
      expect(bottom - top).toBeLessThanOrEqual(GRID_BOTTOM - GRID_TOP);
      expect(Math.abs((top - GRID_TOP) - (GRID_BOTTOM - bottom))).toBeLessThanOrEqual(1);
      for (const box of boxes) {
        expect(box.height).toBeLessThanOrEqual(400);
        expect(box.height).toBeGreaterThan(0);
      }
    }

    const four = gridFor(4);
    expect(four[0]!.x).toBe(MARGIN);
    expect(four[3]!.x + four[3]!.width).toBe(1920 - MARGIN);
    expect(four[0]!.y).toBe(300);
    expect(four[0]!.height).toBe(400);

    const seven = gridFor(7);
    const topRow = seven.filter((box) => box.y === seven[0]!.y);
    const bottomRow = seven.filter((box) => box.y > seven[0]!.y);
    expect(topRow).toHaveLength(4);
    expect(bottomRow).toHaveLength(3);
    expect(topRow[0]!.x).toBe(MARGIN);
    expect(topRow[3]!.x + topRow[3]!.width).toBe(1920 - MARGIN);
    expect(topRow[0]!.y).toBe(120);
    expect(bottomRow[0]!.y + bottomRow[0]!.height).toBe(880);
  });

  it("joins every arrow between horizontally or vertically adjacent cards", () => {
    for (let count = 1; count <= 7; count += 1) {
      const boxes = gridFor(count);
      const arrows = arrowsFor(boxes);
      expect(arrows).toHaveLength(Math.max(count - 1, 0));
      for (const arrow of arrows) {
        const from = boxes[arrow.from]!;
        const to = boxes[arrow.to]!;
        const fromCx = from.x + from.width / 2;
        const fromCy = from.y + from.height / 2;
        const toCx = to.x + to.width / 2;
        const toCy = to.y + to.height / 2;
        const horizontal = Math.abs(fromCy - toCy) < 1 && Math.abs(toCx - fromCx) > from.width;
        const vertical = Math.abs(fromCx - toCx) < 1 && Math.abs(toCy - fromCy) > from.height;
        expect(horizontal || vertical).toBe(true);
      }
    }
  });
});

describe("wrapLabel", () => {
  const stub = (text: string, size: number) => text.length * size * 0.5;

  it("never returns an ellipsis for labels up to 3 words of 14 letters", () => {
    const label = "aaaaaaaaaaaaaa bbbbbbbbbbbbbb cccccccccccccc";
    for (const width of [336, 400, 600]) {
      const layout = wrapLabel(label, width, stub, [48, 40]);
      expect(layout.lines.join(" ")).not.toContain("…");
      expect(layout.lines.join(" ")).toBe(label);
      expect([48, 40]).toContain(layout.size);
    }
  });

  it("shrinks to 40 px only when 48 px does not fit in 2 lines", () => {
    expect(wrapLabel("Front door", 336, stub).size).toBe(48);
    const tight = wrapLabel("aaaaaaaaaaaaaa bbbbbbbbbbbbbb cccccccccccc", 336, stub);
    expect(tight.size).toBe(40);
    expect(tight.lines.join(" ")).toBe("aaaaaaaaaaaaaa bbbbbbbbbbbbbb cccccccccccc");
  });
});

describe("summaryLayout", () => {
  it("keeps 3 rows above y 960 and the footer fixed at 1000", () => {
    const layout = summaryLayout(3);
    expect(layout.titleY).toBe(200);
    expect(layout.rows).toHaveLength(3);
    expect(layout.rows[0]!.y).toBe(320);
    expect(layout.rows[1]!.y).toBe(510);
    expect(layout.rows[2]!.y).toBe(700);
    for (const row of layout.rows) {
      expect(row.bottom).toBeLessThan(960);
      expect(row.whyY + 22).toBeLessThan(960);
    }
    expect(layout.footerY).toBe(1000);
  });
});

describe("codeWindow", () => {
  it("returns at most 5 lines centred on the focus line inside the step", () => {
    expect(codeWindow(6, [4, 12])).toEqual([4, 8]);
    expect(codeWindow(10, [4, 12])).toEqual([8, 12]);
    expect(codeWindow(8, [4, 12])).toEqual([6, 10]);
    expect(codeWindow(4, [4, 6])).toEqual([4, 6]);
    expect(codeWindow(12, [4, 12])).toEqual([10, 12]);
    const window = codeWindow(7, [5, 8]);
    expect(window[1] - window[0] + 1).toBeLessThanOrEqual(5);
    expect(window[0]).toBeGreaterThanOrEqual(5);
    expect(window[1]).toBeLessThanOrEqual(8);
    expect(window[0]).toBeLessThanOrEqual(7);
    expect(window[1]).toBeGreaterThanOrEqual(7);
  });

  it("clamps a focus line outside the step into the step", () => {
    expect(codeWindow(2, [5, 9])).toEqual([5, 7]);
    expect(codeWindow(99, [5, 9])).toEqual([7, 9]);
    expect(codeWindow(6, [5, 9])).toEqual([5, 8]);
  });
});

describe("orderParts", () => {
  it("puts flow stops first in order, then the rest", () => {
    const parts = [
      { moduleId: "a" },
      { moduleId: "b" },
      { moduleId: "c" },
      { moduleId: "d" },
    ];
    const ordered = orderParts(parts, { stops: [{ moduleId: "c" }, { moduleId: "a" }] });
    expect(ordered.map((part) => part.moduleId)).toEqual(["c", "a", "b", "d"]);
  });
});

describe("pillPosition", () => {
  it("sits above the card's top edge when the dot is on a card, never on the card", () => {
    const cards = gridFor(4);
    for (const card of cards) {
      const dot = { x: card.x + card.width / 2, y: card.y + card.height / 2 };
      const pill = pillPosition(dot, 300, 60, cards);
      expect(pill.y + 60).toBeLessThanOrEqual(card.y);
      expect(pill.y + 60).toBeLessThan(dot.y);
      expect(pill.x).toBeGreaterThanOrEqual(MARGIN);
      expect(pill.x + 300).toBeLessThanOrEqual(1920 - MARGIN);
    }
  });

  it("keeps the pill above the card while the dot moves between cards", () => {
    const cards = gridFor(6);
    const from = cards[0]!;
    const to = cards[1]!;
    const gapX = (from.x + from.width + to.x) / 2;
    const y = from.y + from.height / 2;
    for (const x of [from.x + 40, from.x + from.width / 2, gapX, to.x + to.width / 2, to.x + to.width - 40]) {
      const pill = pillPosition({ x, y }, 300, 60, cards);
      expect(pill.y + 60).toBeLessThanOrEqual(from.y);
    }
  });
});

describe("buildScenes", () => {
  const tagline = { beginner: "x", developer: "x", expert: "x" };

  it("orders scenes with the story after the title and skips the flow scene when flow is null", () => {
    const stop = { moduleId: "router", caption: { beginner: "x", developer: "x", expert: "x" } };
    const withFlow = buildScenes({ tagline, flow: { subject: "a web request", stops: [stop, stop, stop] }, partCount: 5, stepCount: 3 });
    expect(withFlow.map((scene) => scene.kind)).toEqual(["title", "story", "big-picture", "main-flow", "steps", "steps", "steps", "summary"]);

    const withoutFlow = buildScenes({ tagline, flow: null, partCount: 5, stepCount: 3 });
    expect(withoutFlow.map((scene) => scene.kind)).toEqual(["title", "story", "big-picture", "steps", "steps", "steps", "summary"]);
  });

  it("stays between 60 and 90 s for 1 to 5 parts and 0 to 4 steps, with the story scene and voice", () => {
    const flow = { subject: "a web request", stops: [{ moduleId: "a", caption: { beginner: "x", developer: "x", expert: "x" } }] };
    for (let parts = 1; parts <= 5; parts += 1) {
      for (let steps = 0; steps <= 4; steps += 1) {
        for (const option of [null, flow] as const) {
          const scenes = buildScenes({ tagline, flow: option, partCount: parts, stepCount: steps });
          const total = scenes.reduce((sum, scene) => sum + scene.durationMs, 0);
          expect(total).toBeGreaterThanOrEqual(60000);
          expect(total).toBeLessThanOrEqual(MAX_TOTAL_MS);
        }
      }
    }
    const durations: Record<string, number> = { title: 3000, story: 5000, summary: 4000 };
    for (let index = 0; index < 5; index += 1) durations[`part-${index}`] = 3000;
    for (let index = 0; index < 3; index += 1) durations[`flow-${index}`] = 3200;
    for (let index = 0; index < 4; index += 1) durations[`step-${index}`] = 4500;
    const timeline = buildTimeline({ tagline, flow, partCount: 5, stepCount: 4, durations });
    const total = timeline.scenes.reduce((sum, scene) => sum + scene.durationMs, 0);
    expect(total).toBeGreaterThanOrEqual(60000);
    expect(total).toBeLessThanOrEqual(MAX_TOTAL_MS);
  });

  it("places scenes contiguously from zero", () => {
    const stop = { moduleId: "router", caption: { beginner: "x", developer: "x", expert: "x" } };
    const scenes = buildScenes({ tagline, flow: { subject: "a web request", stops: [stop, stop, stop] }, partCount: 5, stepCount: 4 });
    let cursor = 0;
    for (const scene of scenes) {
      expect(scene.startMs).toBe(cursor);
      cursor += scene.durationMs;
    }
  });

  it("gives each spoken slot at least the audio plus 500 ms", () => {
    const flow = { subject: "a web request", stops: [{ moduleId: "a", caption: { beginner: "x", developer: "x", expert: "x" } }] };
    const durations: Record<string, number> = { title: 3000, story: 4200, "part-0": 1500, "part-1": 2600, summary: 2200 };
    for (let index = 0; index < 3; index += 1) {
      durations[`flow-${index}`] = 1200 + index * 100;
      durations[`step-${index}`] = 4000 + index * 500;
    }
    const timeline = buildTimeline({
      tagline,
      flow,
      partCount: 2,
      stepCount: 3,
      durations,
    });
    for (const slot of timeline.slots) {
      const audio = durations[slot.key];
      if (audio === undefined) continue;
      expect(slot.spoken).toBe(true);
      expect(slot.durationMs).toBeGreaterThanOrEqual(audio + VOICE_GAP_MS);
    }
    const keys = timeline.slots.map((slot) => slot.key);
    expect(keys).toContain("title");
    expect(keys).toContain("story");
    expect(keys).toContain("summary");
    expect(keys.indexOf("story")).toBe(keys.indexOf("title") + 1);
  });

  it("makes parts silent and drops the last step to stay under 90 s", () => {
    const stop = { moduleId: "router", caption: { beginner: "x", developer: "x", expert: "x" } };
    const flow = { subject: "a web request", stops: [stop, stop, stop] };
    const durations: Record<string, number> = { title: 5000, story: 4000, summary: 5000 };
    for (let index = 0; index < 5; index += 1) durations[`part-${index}`] = 9000;
    for (let index = 0; index < 5; index += 1) durations[`flow-${index}`] = 7000;
    for (let index = 0; index < 4; index += 1) durations[`step-${index}`] = 12000;

    const timeline = buildTimeline({ tagline, flow, partCount: 5, stepCount: 4, durations });
    const total = timeline.scenes.reduce((sum, scene) => sum + scene.durationMs, 0);
    expect(total).toBeLessThanOrEqual(MAX_TOTAL_MS);
    expect(timeline.stepCount).toBeLessThan(4);

    const partSlots = timeline.slots.filter((slot) => slot.key.startsWith("part-"));
    expect(partSlots).toHaveLength(5);
    for (const slot of partSlots) {
      expect(slot.spoken).toBe(false);
      expect(slot.durationMs).toBeGreaterThanOrEqual(PART_APPEAR_MS);
    }
  });

  it("stretches holds to at least 60 s with short voice", () => {
    const durations: Record<string, number> = { title: 100, story: 100, summary: 100 };
    const timeline = buildTimeline({ tagline, flow: null, partCount: 1, stepCount: 0, durations });
    const total = timeline.scenes.reduce((sum, scene) => sum + scene.durationMs, 0);
    expect(total).toBe(60000);
  });
});
