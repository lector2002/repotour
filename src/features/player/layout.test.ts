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
  function placedOf(modules: { id: string }[], edges: { from: string; to: string; kind: "import"; weight: number }[]) {
    const positions = layoutModules(
      modules.map((module) => ({ ...module, name: module.id, description: "", files: [] })),
      edges,
    );
    return modules.map((module) => {
      const position = positions.get(module.id) ?? { x: 0, y: 0 };
      return { id: module.id, x: position.x, y: position.y, width: NODE_WIDTH, height: NODE_HEIGHT };
    });
  }

  it("keeps a 14-module map inside the reference frame at a readable zoom", () => {
    const modules = Array.from({ length: 14 }, (_, index) => ({ id: `m${index}` }));
    const edges = modules.slice(1).map((module, index) => ({
      from: `m${index}`,
      to: module.id,
      kind: "import" as const,
      weight: 1,
    }));
    const placed = placedOf(modules, edges);
    expect(placed).toHaveLength(14);
    const zoom = fitViewport(placed, viewport, 0.08, 1)?.zoom ?? 0;
    expect(zoom).toBeGreaterThanOrEqual(0.5);
    expect(zoom).toBeLessThanOrEqual(1);
  });

  it("puts import targets in a later rank with a gap wide enough for edges", () => {
    const modules = [{ id: "core" }, { id: "entry" }, { id: "util" }];
    const edges = [
      { from: "entry", to: "core", kind: "import" as const, weight: 1 },
      { from: "core", to: "util", kind: "import" as const, weight: 1 },
    ];
    const positions = layoutModules(
      modules.map((module) => ({ ...module, name: module.id, description: "", files: [] })),
      edges,
    );
    const entry = positions.get("entry");
    const core = positions.get("core");
    const util = positions.get("util");
    expect(entry && core && util).toBeTruthy();
    if (!entry || !core || !util) return;
    expect(core.x).toBeGreaterThan(entry.x + NODE_WIDTH);
    expect(util.x).toBeGreaterThan(core.x + NODE_WIDTH);
    expect(core.x - (entry.x + NODE_WIDTH)).toBeGreaterThanOrEqual(32);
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
