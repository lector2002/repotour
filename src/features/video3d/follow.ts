import type { Scene, Slot } from "@/features/video/layout";
import {
  add,
  blendPose,
  cross,
  normalize,
  projectPoint,
  scale,
  smoothstep,
  type CameraState,
} from "./cameraMath";
import { objectCornersAt, type CameraContext } from "./camera";
import { activeStationAt, flowPacketProgress, packetStateAt } from "./journey";
import { pathSampleAt, type Vec3 } from "./layout3d";

const FOLLOW_ELEVATION_DEG = 33;
const FOLLOW_SIDE_DEG = 18;
const STATION_FILL_MAX = 0.6;
const FOLLOW_TANGENT_SPAN = 0.15;
const FLOW_TRANSITION_MS = 3200;
const STATION_BOX_HEIGHT = 5.0;
const STATION_BOX_HALF = 1.55;
const STATION_BOX_MID = STATION_BOX_HEIGHT * 0.44;
const VISITOR_BOX_HEIGHT = 2.6;
const VISITOR_BOX_HALF = 0.9;
const VISITOR_BOX_MID = VISITOR_BOX_HEIGHT * 0.5;
const MIN_DISTANCE = 9;
const DISTANCE_BLEND_MS = 500;
const UP: Vec3 = { x: 0, y: 1, z: 0 };

export { activeStationAt, flowPacketProgress, packetStateAt, FLOW_TRANSITION_MS };

export type { CameraContext };

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function boxFrame(camera: CameraState, center: Vec3, boxHeight: number, boxHalf: number): { x0: number; x1: number; y0: number; y1: number } | null {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const corner of objectCornersAt(center, boxHeight, boxHalf)) {
    const p = projectPoint(camera, corner);
    if (p.z <= 0.1) return null;
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
  }
  return { x0, x1, y0, y1 };
}

function flowTangentAt(ctx: CameraContext, progress: number): Vec3 {
  const before = pathSampleAt(ctx.flowPath, Math.max(progress - FOLLOW_TANGENT_SPAN, 0)).position;
  const after = pathSampleAt(ctx.flowPath, Math.min(progress + FOLLOW_TANGENT_SPAN, 1)).position;
  const dx = after.x - before.x;
  const dz = after.z - before.z;
  const len = Math.hypot(dx, dz);
  if (len < 1e-5) return { x: 1, y: 0, z: 0 };
  return { x: dx / len, y: 0, z: dz / len };
}

function followDirection(tangent: Vec3): Vec3 {
  const flat = normalize({ x: tangent.x, y: 0, z: tangent.z });
  const side = normalize(cross(flat, UP));
  const elevation = (FOLLOW_ELEVATION_DEG * Math.PI) / 180;
  const sideAngle = (FOLLOW_SIDE_DEG * Math.PI) / 180;
  const horizontal = Math.cos(elevation);
  return normalize({
    x: -flat.x * horizontal * Math.cos(sideAngle) + side.x * horizontal * Math.sin(sideAngle),
    y: Math.sin(elevation),
    z: -flat.z * horizontal * Math.cos(sideAngle) + side.z * horizontal * Math.sin(sideAngle),
  });
}

function fitDistance(ctx: CameraContext, center: Vec3, boxHeight: number, boxHalf: number, boxMid: number, tangent: Vec3): number {
  const dir = followDirection(tangent);
  const look: Vec3 = { x: center.x, y: boxMid, z: center.z };
  let distance = MIN_DISTANCE;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const camera: CameraState = { position: add(look, scale(dir, distance)), target: look, fov: 40 };
    const frame = boxFrame(camera, center, boxHeight, boxHalf);
    if (!frame) {
      distance *= 1.08;
      continue;
    }
    const share = frame.y1 - frame.y0;
    if (share <= STATION_FILL_MAX && frame.x0 >= 0.05 && frame.x1 <= 0.95 && frame.y0 >= 0.03 && frame.y1 <= 0.97) break;
    distance *= 1.06;
  }
  return distance;
}

function stationCenterOf(ctx: CameraContext, slotIndex: number): Vec3 {
  const stationIndex = ctx.flowStopIndexes[Math.min(slotIndex, ctx.flowStopIndexes.length - 1)] ?? 0;
  return ctx.positions[stationIndex] ?? { x: 0, y: 0, z: 0 };
}

function stationDistanceOf(ctx: CameraContext, slotIndex: number): number {
  const fraction = ctx.stationFractions[Math.min(slotIndex, ctx.stationFractions.length - 1)] ?? 1;
  return fitDistance(ctx, stationCenterOf(ctx, slotIndex), STATION_BOX_HEIGHT, STATION_BOX_HALF, STATION_BOX_MID, flowTangentAt(ctx, fraction));
}

function slotPose(ctx: CameraContext, slotIndex: number, localT: number, slotMs: number): CameraState {
  const eased = smoothstep(clamp01(localT));
  const prevCenter = slotIndex === 0 ? ctx.visitor : stationCenterOf(ctx, slotIndex - 1);
  const curCenter = stationCenterOf(ctx, slotIndex);
  const prevFraction = slotIndex === 0 ? 0 : ctx.stationFractions[slotIndex - 1] ?? 0;
  const curFraction = ctx.stationFractions[slotIndex] ?? 1;
  const look: Vec3 = {
    x: lerp(prevCenter.x, curCenter.x, eased),
    y: STATION_BOX_MID,
    z: lerp(prevCenter.z, curCenter.z, eased),
  };
  const tangent = flowTangentAt(ctx, lerp(prevFraction, curFraction, eased));
  const dir = followDirection(tangent);
  const current = stationDistanceOf(ctx, slotIndex);
  const previous = slotIndex === 0 ? current : stationDistanceOf(ctx, slotIndex - 1);
  const blend = slotIndex === 0 ? 1 : smoothstep(clamp01((localT * slotMs) / DISTANCE_BLEND_MS));
  const distance = lerp(previous, current, blend);
  return { position: add(look, scale(dir, distance)), target: look, fov: 40 };
}

function visitorPose(ctx: CameraContext): CameraState {
  const distance = fitDistance(ctx, ctx.visitor, VISITOR_BOX_HEIGHT, VISITOR_BOX_HALF, VISITOR_BOX_MID, flowTangentAt(ctx, 0));
  const dir = followDirection(flowTangentAt(ctx, 0));
  const look: Vec3 = { x: ctx.visitor.x, y: VISITOR_BOX_MID, z: ctx.visitor.z };
  return { position: add(look, scale(dir, distance)), target: look, fov: 40 };
}

function flowSlots(ctx: CameraContext, scene: Scene): Slot[] {
  const end = scene.startMs + scene.durationMs;
  return ctx.slots
    .filter(
      (slot) =>
        slot.startMs >= scene.startMs &&
        slot.startMs < end &&
        slot.key.startsWith("flow-") &&
        slot.key !== "flow-tail",
    )
    .sort((a, b) => a.startMs - b.startMs);
}

export function followPose(ctx: CameraContext, scene: Scene, tMs: number): CameraState {
  const slots = flowSlots(ctx, scene);
  if (slots.length === 0) return visitorPose(ctx);
  const lastSlot = slots[slots.length - 1]!;
  const outboundEnd = lastSlot.startMs + lastSlot.durationMs;
  const sceneEnd = scene.startMs + scene.durationMs;
  if (tMs >= outboundEnd) {
    const tailT = clamp01((tMs - outboundEnd) / Math.max(sceneEnd - outboundEnd, 1));
    return blendPose(slotPose(ctx, slots.length - 1, 1, lastSlot.durationMs), visitorPose(ctx), smoothstep(tailT));
  }
  let slotIndex = 0;
  for (let index = 0; index < slots.length; index += 1) {
    if (tMs >= slots[index]!.startMs) slotIndex = index;
  }
  const slot = slots[slotIndex]!;
  const localT = clamp01((tMs - slot.startMs) / Math.max(slot.durationMs, 1));
  return slotPose(ctx, slotIndex, localT, slot.durationMs);
}
