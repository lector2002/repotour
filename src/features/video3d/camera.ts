import type { Scene, Slot } from "@/features/video/layout";
import {
  add,
  blendPose,
  blendSpherical,
  CAMERA_ASPECT,
  CAMERA_FOV,
  clamp01,
  cross,
  directionFrom,
  easeOut,
  normalize,
  projectPoint,
  scale,
  shiftTarget,
  TAN_HALF_H,
  TAN_HALF_V,
  type CameraState,
} from "./cameraMath";
import { FLOW_TRANSITION_MS, followPose } from "./follow";
import { layoutBounds, OBJECT_RADIUS, type Vec3 } from "./layout3d";

export type { Vec3 };
export {
  blendSpherical,
  CAMERA_ASPECT,
  CAMERA_FOV,
  clamp01,
  easeOut,
  TAN_HALF_H,
  TAN_HALF_V,
};

export type CameraContext = {
  scenes: Scene[];
  slots: Slot[];
  positions: Vec3[];
  pathPoints: Vec3[];
  flowPath: Vec3[];
  visitor: Vec3;
  stationFractions: number[];
  flowStopIndexes: number[];
  stepPartIndexes: number[];
  story: { actor: Vec3; building: Vec3 };
};

export { activeStationAt, FLOW_TRANSITION_MS, flowPacketProgress, packetStateAt } from "./follow";

const OVERVIEW_YAW = -0.45;
const UP: Vec3 = { x: 0, y: 1, z: 0 };

const OBJECT_HALF = 1.35;
const OBJECT_HEIGHT = 3.6;

export function objectCornersAt(center: Vec3, height = OBJECT_HEIGHT, half = OBJECT_HALF): Vec3[] {
  const out: Vec3[] = [];
  for (const dx of [-half, half]) {
    for (const dz of [-half, half]) {
      out.push({ x: center.x + dx, y: 0, z: center.z + dz });
      out.push({ x: center.x + dx, y: height, z: center.z + dz });
    }
  }
  return out;
}

function orbitPose(ctx: CameraContext, yaw: number, pitch: number, distanceScale: number): CameraState {
  const bounds = layoutBounds(ctx.positions);
  const width = bounds.maxX - bounds.minX + OBJECT_RADIUS * 2;
  const depth = bounds.maxZ - bounds.minZ + OBJECT_RADIUS * 2;
  const target: Vec3 = { x: bounds.centerX, y: 1.2, z: bounds.centerZ };
  const projectedWidth = width * Math.abs(Math.cos(yaw)) + depth * Math.abs(Math.sin(yaw));
  const projectedHeight = depth * Math.abs(Math.cos(pitch)) + 3.2 * Math.sin(pitch);
  const fitWidth = projectedWidth / 2 / TAN_HALF_H / 0.87;
  const fitHeight = projectedHeight / 2 / TAN_HALF_V / 0.6;
  const distance = Math.max(fitWidth, fitHeight, 9.5) * distanceScale;
  return {
    position: add(target, scale(directionFrom(yaw, pitch), distance)),
    target,
    fov: CAMERA_FOV,
  };
}

function storyPose(ctx: CameraContext, progress: number): CameraState {
  const actor = ctx.story.actor;
  const building = ctx.story.building;
  const target: Vec3 = { x: (actor.x + building.x) / 2, y: 1.8, z: (actor.z + building.z) / 2 };
  const yaw = 0.06;
  const pitch = 0.46;
  const width = Math.abs(building.x - actor.x) + 5.4;
  const depth = Math.abs(building.z - actor.z) + 4;
  const fitWidth = width / 2 / TAN_HALF_H / 0.8;
  const fitHeight = (depth * Math.cos(pitch) + 3.5 * Math.sin(pitch)) / 2 / TAN_HALF_V / 0.62;
  const distance = Math.max(fitWidth, fitHeight, 10) * (1 - 0.04 * progress);
  return {
    position: add(target, scale(directionFrom(yaw, pitch), distance)),
    target,
    fov: CAMERA_FOV,
  };
}

const STEP_YAW = OVERVIEW_YAW - 0.18;
const STEP_PITCH = 0.44;
const STEP_OBJECT_SHARE = 0.4;
const STEP_PANEL_X0 = 0.44;
const STEP_OBJECT_CENTER_X = STEP_OBJECT_SHARE / 2;
const STEP_MIN_DISTANCE = 9;

function objectFrame(camera: CameraState, part: Vec3): { x0: number; x1: number; y0: number; y1: number } | null {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  let seen = false;
  for (const corner of objectCornersAt(part)) {
    const p = projectPoint(camera, corner);
    if (p.z <= 0.1) return null;
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
    seen = true;
  }
  return seen ? { x0, x1, y0, y1 } : null;
}

function stepPose(ctx: CameraContext, stepIndex: number, localMs: number, durationMs: number): CameraState {
  const partIndex = ctx.stepPartIndexes[stepIndex] ?? 0;
  const part = ctx.positions[partIndex] ?? { x: 0, y: 0, z: 0 };
  const dir = directionFrom(STEP_YAW, STEP_PITCH);
  const right = normalize(cross(scale(dir, -1), UP));
  const pullT = easeOut(clamp01((localMs - (durationMs - 900)) / 900));
  const objectCenter: Vec3 = { x: part.x, y: 1.4, z: part.z };
  const shiftPerDistance = (0.5 - STEP_OBJECT_CENTER_X) * 2 * TAN_HALF_H;

  let distance = STEP_MIN_DISTANCE;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const target = add(objectCenter, scale(right, shiftPerDistance * distance));
    const camera: CameraState = {
      position: add(target, scale(dir, distance)),
      target,
      fov: CAMERA_FOV,
    };
    const frame = objectFrame(camera, part);
    if (!frame) {
      distance *= 1.1;
      continue;
    }
    if (frame.x0 >= 0.02 && frame.x1 <= STEP_OBJECT_SHARE && frame.y0 >= 0.02 && frame.y1 <= 0.98) break;
    distance *= 1.08;
  }

  const finalDistance = distance * (1 + 0.55 * pullT);
  const target = add(objectCenter, scale(right, shiftPerDistance * finalDistance));
  return {
    position: add(target, scale(dir, finalDistance)),
    target,
    fov: CAMERA_FOV,
  };
}

export function stepPanelRect(): { x0: number; x1: number } {
  return { x0: STEP_PANEL_X0, x1: 1 };
}

function sceneIndexAt(scenes: Scene[], timeMs: number): number {
  for (let index = 0; index < scenes.length; index += 1) {
    const scene = scenes[index]!;
    if (timeMs < scene.startMs + scene.durationMs || index === scenes.length - 1) return index;
  }
  return Math.max(scenes.length - 1, 0);
}

function stepIndexFor(scenes: Scene[], sceneIndex: number): number {
  let index = 0;
  for (let i = 0; i < sceneIndex; i += 1) {
    if (scenes[i]?.kind === "steps") index += 1;
  }
  return index;
}

export function stepObjectFrameAt(ctx: CameraContext, tMs: number): { x0: number; x1: number; y0: number; y1: number } | null {
  const scenes = ctx.scenes;
  const index = sceneIndexAt(scenes, tMs);
  const scene = scenes[index];
  if (!scene || scene.kind !== "steps") return null;
  const partIndex = ctx.stepPartIndexes[stepIndexFor(scenes, index)] ?? 0;
  const part = ctx.positions[partIndex];
  if (!part) return null;
  return objectFrame(cameraAt(ctx, tMs), part);
}

function ownPose(ctx: CameraContext, scene: Scene, localMs: number, stepIndex: number): CameraState {
  const progress = clamp01(localMs / Math.max(scene.durationMs, 1));
  if (scene.kind === "title") {
    const intro = easeOut(clamp01(localMs / Math.min(Math.max(scene.durationMs * 0.7, 1500), 3400)));
    const from = orbitPose(ctx, OVERVIEW_YAW + 0.55, 1.12, 1.85);
    const to = orbitPose(ctx, OVERVIEW_YAW, 0.62, 1);
    return shiftTarget(blendPose(from, to, intro), 0.2);
  }
  if (scene.kind === "story") {
    return storyPose(ctx, easeOut(progress));
  }
  if (scene.kind === "big-picture") {
    const orbit = easeOut(progress);
    return orbitPose(ctx, OVERVIEW_YAW - 0.35 + 0.7 * orbit, 0.62, 1);
  }
  if (scene.kind === "main-flow") {
    return followPose(ctx, scene, scene.startMs + localMs);
  }
  if (scene.kind === "steps") {
    return stepPose(ctx, stepIndex, localMs, scene.durationMs);
  }
  return shiftTarget(orbitPose(ctx, OVERVIEW_YAW + 0.2, 0.98, 1), -0.25);
}

function transitionMs(kind: Scene["kind"]): number {
  if (kind === "summary") return 1400;
  if (kind === "main-flow") return FLOW_TRANSITION_MS;
  if (kind === "steps") return 600;
  return 900;
}

export function cameraAt(ctx: CameraContext, tMs: number): CameraState {
  const scenes = ctx.scenes;
  if (scenes.length === 0) {
    return orbitPose(ctx, OVERVIEW_YAW, 0.62, 1);
  }
  const index = sceneIndexAt(scenes, tMs);
  const scene = scenes[index]!;
  const localMs = Math.min(Math.max(tMs - scene.startMs, 0), scene.durationMs);
  const own = ownPose(ctx, scene, localMs, stepIndexFor(scenes, index));
  if (index === 0) return own;
  const previous = scenes[index - 1]!;
  const previousOwn = ownPose(ctx, previous, previous.durationMs, stepIndexFor(scenes, index - 1));
  const window = transitionMs(scene.kind);
  if (localMs >= window) return own;
  const blend =
    scene.kind === "main-flow" ? smoothstepOf(localMs / window) : easeOut(clamp01(localMs / window));
  if (scene.kind === "main-flow") return blendSpherical(previousOwn, own, blend);
  return blendPose(previousOwn, own, blend);
}

function smoothstepOf(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}
