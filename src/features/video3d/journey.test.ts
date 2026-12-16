import { describe, expect, it } from "vitest";
import type { Scene, Slot } from "@/features/video/layout";
import { journeyAt, outboundEnd, type JourneyContext } from "./journey";
import { layoutWorld } from "./layout3d";

function fixture(): JourneyContext {
  const flowStopIndexes = [0, 1, 3];
  const { flowPath, visitor, stationFractions } = layoutWorld(4, flowStopIndexes);
  const scenes: Scene[] = [
    { kind: "title", startMs: 0, durationMs: 6000 },
    { kind: "story", startMs: 6000, durationMs: 7000 },
    { kind: "big-picture", startMs: 13000, durationMs: 8000 },
    { kind: "main-flow", startMs: 21000, durationMs: 12000 },
    { kind: "steps", startMs: 33000, durationMs: 8000 },
    { kind: "summary", startMs: 41000, durationMs: 8000 },
  ];
  const slots: Slot[] = [
    { key: "flow-0", startMs: 21000, durationMs: 3500, spoken: true },
    { key: "flow-1", startMs: 24500, durationMs: 3500, spoken: true },
    { key: "flow-2", startMs: 28000, durationMs: 3500, spoken: true },
    { key: "flow-tail", startMs: 31500, durationMs: 1500, spoken: false },
  ];
  return { scenes, slots, flowPath, visitor, stationFractions, flowStopIndexes };
}

function distance(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

describe("journeyAt", () => {
  it("starts at the visitor and is hidden outside the flow scene", () => {
    const ctx = fixture();
    const flow = ctx.scenes.find((scene) => scene.kind === "main-flow")!;
    expect(journeyAt(ctx, 0).visible).toBe(false);
    expect(journeyAt(ctx, flow.startMs + flow.durationMs + 1).visible).toBe(false);
    const start = journeyAt(ctx, flow.startMs);
    expect(start.visible).toBe(true);
    expect(start.kind).toBe("request");
    expect(distance(start.position, ctx.visitor)).toBeLessThan(0.2);
  });

  it("turns into the page card at the last stop and travels back to the visitor", () => {
    const ctx = fixture();
    const flow = ctx.scenes.find((scene) => scene.kind === "main-flow")!;
    const end = flow.startMs + flow.durationMs;
    const turn = outboundEnd(ctx);
    const before = journeyAt(ctx, turn - 1);
    const after = journeyAt(ctx, turn + 1);
    expect(before.kind).toBe("request");
    expect(after.kind).toBe("page");

    const lastStationFraction = ctx.stationFractions[ctx.stationFractions.length - 1]!;
    const lastStationIndex = ctx.stationFractions.length - 1;
    const positions = layoutWorld(4, ctx.stationFractions.length > 0 ? [0, 1, 3] : []).positions;
    const lastStation = positions[[0, 1, 3][lastStationIndex]!]!;
    expect(distance(after.position, lastStation)).toBeLessThan(1);
    expect(lastStationFraction).toBeGreaterThan(0.5);

    const finished = journeyAt(ctx, end);
    expect(finished.kind).toBe("page");
    expect(distance(finished.position, ctx.visitor)).toBeLessThan(0.2);
    expect(finished.visitorGlow).toBeGreaterThan(0.9);
  });

  it("lights the visitor only on the way back", () => {
    const ctx = fixture();
    const flow = ctx.scenes.find((scene) => scene.kind === "main-flow")!;
    const end = flow.startMs + flow.durationMs;
    expect(journeyAt(ctx, flow.startMs + 1000).visitorGlow).toBe(0);
    expect(journeyAt(ctx, end - 100).visitorGlow).toBeGreaterThan(0);
  });
});
