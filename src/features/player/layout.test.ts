import { describe, expect, it } from "vitest";
import {
  NODE_HEIGHT,
  NODE_WIDTH,
  fitViewport,
  layoutModules,
  visibleNeighborhood,
  zoomFor,
  type NodeBox,
} from "./layout";

const viewport = { width: 807, height: 688 };

function box(id: string, x: number): NodeBox {
  return { id, x, y: 0, width: NODE_WIDTH, height: NODE_HEIGHT };
}

const boxes = new Map([
  ["current", box("current", 0)],
  ["near", box("near", 296)],
  ["far", box("far", 2000)],
]);

describe("fitViewport", () => {
  it("centers every box inside the frame with padding", () => {
    const all = [box("a", 0), box("b", 400), { ...box("c", 0), y: 300 }];
    const next = fitViewport(all, viewport, 0.08, 1);
    expect(next).not.toBeNull();
    if (!next) return;
    const left = all[0]!.x * next.zoom + next.x;
    const right = (all[1]!.x + NODE_WIDTH) * next.zoom + next.x;
    expect(left).toBeGreaterThanOrEqual(viewport.width * 0.08 - 0.5);
    expect(right).toBeLessThanOrEqual(viewport.width * 0.92 + 0.5);
    expect(next.zoom).toBeLessThanOrEqual(1);
  });

  it("never zooms past the cap on a single node", () => {
    const next = fitViewport([box("a", 0)], viewport, 0.08, 1);
    expect(next?.zoom).toBe(1);
  });

  it("returns null without boxes", () => {
    expect(fitViewport([], viewport)).toBeNull();
  });
});

describe("layoutModules", () => {
  it("keeps a 14-module map fittable at zoom 1 in the reference frame", () => {
    const modules = Array.from({ length: 14 }, (_, index) => ({
      id: `m${index}`,
      name: `Module ${index}`,
      description: "",
      files: [],
    }));
    const edges = modules.slice(1).map((module, index) => ({
      from: `m${index}`,
      to: module.id,
      kind: "import" as const,
      weight: 1,
    }));
    const positions = layoutModules(modules, edges);
    const placed = modules.map((module) => {
      const position = positions.get(module.id) ?? { x: 0, y: 0 };
      return { id: module.id, x: position.x, y: position.y, width: NODE_WIDTH, height: NODE_HEIGHT };
    });
    expect(placed).toHaveLength(14);
    expect(fitViewport(placed, viewport, 0.08, 1)?.zoom).toBe(1);
  });
});

describe("zoomFor", () => {
  it("fits a single node at 1 or more and shrinks with the span", () => {
    expect(zoomFor([box("current", 0)], viewport)).toBeGreaterThan(1);
    expect(zoomFor([box("current", 0), box("far", 2000)], viewport)).toBeLessThan(0.4);
  });

  it("returns 0 without boxes or a viewport", () => {
    expect(zoomFor([], viewport)).toBe(0);
    expect(zoomFor([box("current", 0)], { width: 0, height: 0 })).toBe(0);
  });
});

describe("visibleNeighborhood", () => {
  it("keeps the current module and adds a neighbor while labels stay legible", () => {
    expect(visibleNeighborhood("current", ["near", "far"], boxes, viewport, 0.95)).toEqual(["current", "near"]);
  });

  it("falls back to the current module when nothing else fits", () => {
    expect(visibleNeighborhood("current", ["far"], boxes, viewport, 0.95)).toEqual(["current"]);
  });

  it("returns an empty list for an unknown current module", () => {
    expect(visibleNeighborhood("missing", ["near"], boxes, viewport, 0.95)).toEqual([]);
  });
});
