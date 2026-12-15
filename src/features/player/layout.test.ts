import { describe, expect, it } from "vitest";
import { NODE_HEIGHT, NODE_WIDTH, visibleNeighborhood, zoomFor, type NodeBox } from "./layout";

const viewport = { width: 807, height: 688 };

function box(id: string, x: number): NodeBox {
  return { id, x, y: 0, width: NODE_WIDTH, height: NODE_HEIGHT };
}

const boxes = new Map([
  ["current", box("current", 0)],
  ["near", box("near", 296)],
  ["far", box("far", 2000)],
]);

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
