import type { Scene, Slot } from "@/features/video/layout";
import { clamp01, easeOut, smoothstep } from "./cameraMath";
import { pathSampleAt, type Vec3 } from "./layout3d";

export type JourneyContext = {
  scenes: Scene[];
  slots: Slot[];
  flowPath: Vec3[];
  visitor: Vec3;
  stationFractions: number[];
  flowStopIndexes: number[];
};

export type JourneyState = {
  visible: boolean;
  position: Vec3;
  heading: number;
  kind: "request" | "page";
  visitorGlow: number;
};

const GLOW_MS = 900;

function flowSceneOf(ctx: JourneyContext): Scene | undefined {
  return ctx.scenes.find((scene) => scene.kind === "main-flow");
}

function flowSlotsOf(ctx: JourneyContext, scene: Scene): Slot[] {
  const end = scene.startMs + scene.durationMs;
  return ctx.slots.filter(
    (slot) => slot.startMs >= scene.startMs && slot.startMs < end && slot.key.startsWith("flow-") && slot.key !== "flow-tail",
  );
}

export function outboundEnd(ctx: JourneyContext): number {
  const scene = flowSceneOf(ctx);
  if (!scene) return 0;
  const slots = flowSlotsOf(ctx, scene);
  const last = slots[slots.length - 1];
  return last ? last.startMs + last.durationMs : scene.startMs;
}

function tailStart(ctx: JourneyContext, scene: Scene): number {
  return outboundEnd(ctx) - scene.startMs;
}

export function flowProgressAt(ctx: JourneyContext, tMs: number): number {
  const stops = ctx.stationFractions;
  const scene = flowSceneOf(ctx);
  if (!scene || stops.length === 0) return 0;
  const lastFraction = stops[stops.length - 1]!;
  if (tMs <= scene.startMs) return 0;
  if (tMs >= scene.startMs + scene.durationMs) return 0;

  const tailFrom = tailStart(ctx, scene);
  if (tailFrom > 0 && tMs >= scene.startMs + tailFrom) {
    const tailT = clamp01((tMs - scene.startMs - tailFrom) / Math.max(scene.durationMs - tailFrom, 1));
    return lastFraction * (1 - smoothstep(tailT));
  }

  const slots = flowSlotsOf(ctx, scene);
  if (slots.length === 0) {
    const fallback = clamp01((tMs - scene.startMs) / tailFrom || 0);
    return lastFraction * smoothstep(fallback);
  }
  let activeIndex = 0;
  for (let index = 0; index < slots.length; index += 1) {
    if (tMs >= slots[index]!.startMs) activeIndex = index;
  }
  const slot = slots[activeIndex]!;
  const to = stops[Math.min(activeIndex, stops.length - 1)] ?? lastFraction;
  const from = activeIndex === 0 ? 0 : stops[activeIndex - 1] ?? 0;
  if (activeIndex >= stops.length - 1 && tMs >= slot.startMs + slot.durationMs) return to;
  const local = clamp01((tMs - slot.startMs) / Math.max(slot.durationMs, 1));
  return from + (to - from) * smoothstep(local);
}

export const flowPacketProgress = flowProgressAt;

export function packetStateAt(ctx: JourneyContext, tMs: number): { position: Vec3; tangent: Vec3 } {
  return pathSampleAt(ctx.flowPath, flowProgressAt(ctx, tMs));
}

export function activeStationAt(ctx: JourneyContext, tMs: number): number {
  const stops = ctx.flowStopIndexes;
  if (stops.length === 0) return -1;
  const scene = flowSceneOf(ctx);
  if (!scene || tMs < scene.startMs) return stops[0]!;
  const slots = flowSlotsOf(ctx, scene);
  let slotIndex = 0;
  for (let index = 0; index < slots.length; index += 1) {
    if (tMs >= slots[index]!.startMs) slotIndex = index;
  }
  return stops[Math.min(slotIndex, stops.length - 1)]!;
}

export function journeyAt(ctx: JourneyContext, tMs: number): JourneyState {
  const scene = flowSceneOf(ctx);
  const base: JourneyState = {
    visible: false,
    position: { ...ctx.visitor },
    heading: 0,
    kind: "request",
    visitorGlow: 0,
  };
  if (!scene) return base;
  const end = scene.startMs + scene.durationMs;
  if (tMs < scene.startMs || tMs > end) return base;

  const turn = outboundEnd(ctx);
  const sample = pathSampleAt(ctx.flowPath, flowProgressAt(ctx, tMs));
  if (tMs <= turn) {
    return {
      visible: true,
      position: sample.position,
      heading: Math.atan2(sample.tangent.x, sample.tangent.z),
      kind: "request",
      visitorGlow: 0,
    };
  }
  const glow = clamp01((tMs - (end - GLOW_MS)) / GLOW_MS);
  return {
    visible: true,
    position: sample.position,
    heading: Math.atan2(-sample.tangent.x, -sample.tangent.z),
    kind: "page",
    visitorGlow: glow,
  };
}

export function storyCardAt(
  ctx: JourneyContext,
  tMs: number,
  storyScene: Scene | undefined,
  from: Vec3,
  to: Vec3,
): { visible: boolean; position: Vec3; heading: number; kind: "request" | "page" } {
  const base = { visible: false, position: { ...from }, heading: 0, kind: "request" as const };
  if (!storyScene) return base;
  const end = storyScene.startMs + storyScene.durationMs;
  if (tMs < storyScene.startMs || tMs > end) return base;
  const forward = clamp01((tMs - storyScene.startMs - 1100) / 900);
  const backward = clamp01((tMs - storyScene.startMs - 2900) / 900);
  if (forward <= 0) return base;
  const t = backward <= 0 ? easeOut(forward) : 1 - easeOut(backward);
  return {
    visible: true,
    position: { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t },
    heading: Math.atan2(to.x - from.x, to.z - from.z),
    kind: backward > 0 ? "page" : "request",
  };
}
