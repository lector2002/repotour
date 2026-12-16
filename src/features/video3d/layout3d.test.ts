import { describe, expect, it } from "vitest";
import { layoutBounds, layoutWorld, OBJECT_RADIUS, pathSampleAt } from "./layout3d";

describe("layoutWorld", () => {
  it("never overlaps objects", () => {
    for (let count = 1; count <= 5; count += 1) {
      const { positions } = layoutWorld(count);
      expect(positions).toHaveLength(count);
      const minGap = OBJECT_RADIUS * 2;
      for (let a = 0; a < positions.length; a += 1) {
        for (let b = a + 1; b < positions.length; b += 1) {
          const pa = positions[a]!;
          const pb = positions[b]!;
          const dist = Math.hypot(pa.x - pb.x, pa.z - pb.z);
          expect(dist).toBeGreaterThan(minGap);
        }
      }
    }
  });

  it("fits a 16:9 overview camera frame", () => {
    for (let count = 1; count <= 5; count += 1) {
      const { positions } = layoutWorld(count);
      const bounds = layoutBounds(positions);
      const width = bounds.maxX - bounds.minX + OBJECT_RADIUS * 2;
      const depth = bounds.maxZ - bounds.minZ + OBJECT_RADIUS * 2;
      expect(width).toBeLessThan(34);
      expect(depth).toBeLessThan(20);
    }
  });

  it("keeps one object at the centre", () => {
    const { positions } = layoutWorld(1);
    expect(positions[0]!.x).toBe(0);
    expect(positions[0]!.z).toBe(0);
  });

  it("returns path points for two or more objects", () => {
    expect(layoutWorld(1).pathPoints).toHaveLength(0);
    expect(layoutWorld(2).pathPoints.length).toBeGreaterThan(1);
  });
});

describe("pathSampleAt", () => {
  it("stays monotonic along x for the main flow", () => {
    const { pathPoints } = layoutWorld(5);
    let lastX = -Infinity;
    for (let s = 0; s <= 40; s += 1) {
      const { position } = pathSampleAt(pathPoints, s / 40);
      expect(position.x).toBeGreaterThanOrEqual(lastX - 1e-6);
      lastX = position.x;
    }
  });

  it("starts and ends on the first and last object", () => {
    const { positions, pathPoints } = layoutWorld(4);
    const first = pathSampleAt(pathPoints, 0).position;
    const last = pathSampleAt(pathPoints, 1).position;
    expect(first.x).toBeCloseTo(positions[0]!.x, 3);
    expect(first.z).toBeCloseTo(positions[0]!.z, 3);
    expect(last.x).toBeCloseTo(positions[3]!.x, 3);
    expect(last.z).toBeCloseTo(positions[3]!.z, 3);
  });
});
