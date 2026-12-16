import { describe, expect, it } from "vitest";
import type { Scene, Slot } from "@/features/video/layout";
import {
  activeStationAt,
  cameraAt,
  FLOW_TRANSITION_MS,
  flowPacketProgress,
  packetStateAt,
  stepObjectFrameAt,
  stepPanelRect,
  type CameraContext,
  type Vec3,
} from "./camera";
import { layoutWorld, storySet } from "./layout3d";

function fixture(): CameraContext {
  const flowStopIndexes = [0, 1, 3];
  const { positions, pathPoints, flowPath, visitor, stationFractions } = layoutWorld(4, flowStopIndexes);
  const scenes: Scene[] = [
    { kind: "title", startMs: 0, durationMs: 6000 },
    { kind: "story", startMs: 6000, durationMs: 7000 },
    { kind: "big-picture", startMs: 13000, durationMs: 8000 },
    { kind: "main-flow", startMs: 21000, durationMs: 14000 },
    { kind: "steps", startMs: 35000, durationMs: 8000 },
    { kind: "steps", startMs: 43000, durationMs: 8000 },
    { kind: "summary", startMs: 51000, durationMs: 8000 },
  ];
  const slots: Slot[] = [
    { key: "flow-0", startMs: 21000, durationMs: 3500, spoken: true },
    { key: "flow-1", startMs: 24500, durationMs: 3500, spoken: true },
    { key: "flow-2", startMs: 28000, durationMs: 3500, spoken: true },
    { key: "flow-tail", startMs: 31500, durationMs: 3500, spoken: false },
  ];
  return {
    scenes,
    slots,
    positions,
    pathPoints,
    flowPath,
    visitor,
    stationFractions,
    flowStopIndexes,
    stepPartIndexes: [1, 2],
    story: storySet(),
  };
}

function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

describe("cameraAt", () => {
  it("is deterministic for the same time", () => {
    const ctx = fixture();
    for (const t of [0, 2500, 6000, 15000, 24000, 36000, 50000]) {
      expect(cameraAt(ctx, t)).toEqual(cameraAt(ctx, t));
    }
  });

  it("has no jump at scene borders", () => {
    const ctx = fixture();
    const epsilon = 0.25;
    for (const scene of ctx.scenes.slice(1)) {
      const before = cameraAt(ctx, scene.startMs - 0.5);
      const after = cameraAt(ctx, scene.startMs + 0.5);
      expect(distance(before.position, after.position)).toBeLessThan(epsilon);
      expect(distance(before.target, after.target)).toBeLessThan(epsilon);
    }
  });

  it("keeps the camera framed over the whole timeline", () => {
    const ctx = fixture();
    const total = ctx.scenes[ctx.scenes.length - 1]!.startMs + ctx.scenes[ctx.scenes.length - 1]!.durationMs;
    for (let t = 0; t <= total; t += 250) {
      const camera = cameraAt(ctx, t);
      expect(Number.isFinite(camera.position.x)).toBe(true);
      expect(distance(camera.position, camera.target)).toBeGreaterThan(4);
    }
  });
});

describe("flowPacketProgress", () => {
  it("rises monotonically to the last stop, then returns to the visitor during the tail", () => {
    const ctx = fixture();
    const flow = ctx.scenes.find((scene) => scene.kind === "main-flow")!;
    const slots = ctx.slots.filter((slot) => slot.key.startsWith("flow-") && slot.key !== "flow-tail");
    const outboundEnd = slots[slots.length - 1]!.startMs + slots[slots.length - 1]!.durationMs;
    let last = -Infinity;
    for (let local = 0; local <= outboundEnd - flow.startMs; local += 50) {
      const progress = flowPacketProgress(ctx, flow.startMs + local);
      expect(progress).toBeGreaterThanOrEqual(last - 1e-9);
      last = progress;
    }
    expect(last).toBeGreaterThan(0.9);
    let down = last;
    for (let local = outboundEnd - flow.startMs; local <= flow.durationMs; local += 50) {
      const progress = flowPacketProgress(ctx, flow.startMs + local);
      expect(progress).toBeLessThanOrEqual(down + 1e-9);
      down = progress;
    }
    expect(down).toBeLessThan(0.02);
  });
});

describe("main flow follow camera", () => {
  it("keeps elevation 30 to 40 degrees, distance at least 9, and smooth motion across the whole flow scene", () => {
    const ctx = fixture();
    const flow = ctx.scenes.find((scene) => scene.kind === "main-flow")!;
    const stops = ctx.flowStopIndexes.map((index) => ctx.positions[index]!);
    const hops = stops.slice(1).map((stop, index) => distance(stop, stops[index]!));
    const hopScale = Math.max(...hops) / Math.min(...hops);
    let previous = cameraAt(ctx, flow.startMs);
    for (let local = 100; local <= flow.durationMs; local += 100) {
      const t = flow.startMs + local;
      const camera = cameraAt(ctx, t);
      const packet = packetStateAt(ctx, t).position;
      const dx = camera.position.x - camera.target.x;
      const dy = camera.position.y - camera.target.y;
      const dz = camera.position.z - camera.target.z;
      const elevation = (Math.atan2(dy, Math.hypot(dx, dz)) * 180) / Math.PI;
      expect(elevation).toBeGreaterThanOrEqual(30);
      expect(elevation).toBeLessThanOrEqual(40);
      const packetDistance = distance(camera.position, packet);
      expect(packetDistance).toBeGreaterThanOrEqual(9);
      const bound = (local <= FLOW_TRANSITION_MS ? 2.2 : 1.2) * hopScale;
      expect(distance(camera.position, previous.position)).toBeLessThan(bound);
      previous = camera;
    }
  });
});

function project(camera: { position: Vec3; target: Vec3; fov: number }, point: Vec3): { x: number; y: number; z: number } {
  const f = (() => {
    const d = { x: camera.target.x - camera.position.x, y: camera.target.y - camera.position.y, z: camera.target.z - camera.position.z };
    const len = Math.hypot(d.x, d.y, d.z) || 1;
    return { x: d.x / len, y: d.y / len, z: d.z / len };
  })();
  const r = (() => {
    const d = { x: f.y * 0 - f.z * 1, y: f.z * 0 - f.x * 0, z: f.x * 1 - f.y * 0 };
    const len = Math.hypot(d.x, d.y, d.z) || 1;
    return { x: d.x / len, y: d.y / len, z: d.z / len };
  })();
  const u = { x: r.y * f.z - r.z * f.y, y: r.z * f.x - r.x * f.z, z: r.x * f.y - r.y * f.x };
  const d = { x: point.x - camera.position.x, y: point.y - camera.position.y, z: point.z - camera.position.z };
  const z = d.x * f.x + d.y * f.y + d.z * f.z;
  const tanV = Math.tan(((camera.fov / 2) * Math.PI) / 180);
  const tanH = tanV * (16 / 9);
  const x = (d.x * r.x + d.y * r.y + d.z * r.z) / (z * tanH);
  const y = (d.x * u.x + d.y * u.y + d.z * u.z) / (z * tanV);
  return { x: (x * 0.5 + 0.5) * 1920, y: (-y * 0.5 + 0.5) * 1080, z };
}

function corners(center: Vec3, halfW = 1.35, halfD = 1.35, height = 3.6): Vec3[] {
  const out: Vec3[] = [];
  for (const dx of [-halfW, halfW]) {
    for (const dz of [-halfD, halfD]) {
      for (const y of [0, height]) {
        out.push({ x: center.x + dx, y, z: center.z + dz });
      }
    }
  }
  return out;
}

describe("camera framing", () => {
  it("fills at least 85% of the frame width in big-picture and summary", () => {
    const ctx = fixture();
    const { positions } = layoutWorld(4);
    for (const kind of ["big-picture", "summary"] as const) {
      const scene = ctx.scenes.find((entry) => entry.kind === kind)!;
      for (const local of [0, scene.durationMs * 0.25, scene.durationMs * 0.5, scene.durationMs * 0.75, scene.durationMs - 1]) {
        const camera = cameraAt(ctx, scene.startMs + local);
        let minX = Infinity;
        let maxX = -Infinity;
        for (const position of positions) {
          for (const corner of corners(position)) {
            const p = project(camera, corner);
            minX = Math.min(minX, p.x);
            maxX = Math.max(maxX, p.x);
          }
        }
        expect((maxX - minX) / 1920).toBeGreaterThanOrEqual(0.85);
      }
    }
  });

  it("fills about half of the frame height with the active station during main flow", () => {
    const ctx = fixture();
    const flow = ctx.scenes.find((entry) => entry.kind === "main-flow")!;
    const slots = ctx.slots.filter((slot) => slot.key.startsWith("flow-") && slot.key !== "flow-tail");
    for (const slot of slots) {
      for (const local of [slot.durationMs * 0.5, slot.durationMs - 1]) {
        const t = slot.startMs + local;
        const camera = cameraAt(ctx, t);
        const active = activeStationAt(ctx, t);
        const center = ctx.positions[active]!;
        let minY = Infinity;
        let maxY = -Infinity;
        let minX = Infinity;
        let maxX = -Infinity;
        for (const corner of corners(center, 1.35, 1.35, 5.0)) {
          const p = project(camera, corner);
          minY = Math.min(minY, p.y);
          maxY = Math.max(maxY, p.y);
          minX = Math.min(minX, p.x);
          maxX = Math.max(maxX, p.x);
        }
        const heightShare = (maxY - minY) / 1080;
        expect(heightShare).toBeGreaterThan(0.4);
        expect(heightShare).toBeLessThan(0.75);
        expect(minX).toBeGreaterThan(-60);
        expect(maxX).toBeLessThan(1920 + 60);
      }
    }
  });

  it("keeps exactly one active station at a time during main flow", () => {
    const ctx = fixture();
    const flow = ctx.scenes.find((entry) => entry.kind === "main-flow")!;
    const seen = new Set<number>();
    for (let local = 0; local <= flow.durationMs; local += 100) {
      const active = activeStationAt(ctx, flow.startMs + local);
      expect(ctx.flowStopIndexes).toContain(active);
      seen.add(active);
    }
    expect(seen.size).toBeGreaterThanOrEqual(2);
  });
});

describe("step panel and object framing", () => {
  it("never intersects the object's projected box for each step camera", () => {
    const ctx = fixture();
    const panel = stepPanelRect();
    const steps = ctx.scenes.filter((entry) => entry.kind === "steps");
    for (const scene of steps) {
      const samples = [1200, scene.durationMs * 0.25, scene.durationMs * 0.5, scene.durationMs * 0.75, scene.durationMs - 900, scene.durationMs - 1];
      for (const local of samples) {
        const t = scene.startMs + local;
        const frame = stepObjectFrameAt(ctx, t);
        expect(frame).not.toBeNull();
        if (!frame) continue;
        expect(frame.x1).toBeLessThanOrEqual(panel.x0 + 1e-6);
        expect(frame.x0).toBeGreaterThanOrEqual(0);
        expect(frame.y0).toBeGreaterThanOrEqual(0);
        expect(frame.y1).toBeLessThanOrEqual(1);
      }
    }
  });
});
