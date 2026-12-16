import type { Vec3 } from "./layout3d";

export type CameraState = { position: Vec3; target: Vec3; fov: number };

export const CAMERA_FOV = 40;
export const CAMERA_ASPECT = 16 / 9;
export const TAN_HALF_V = Math.tan(((CAMERA_FOV / 2) * Math.PI) / 180);
export const TAN_HALF_H = TAN_HALF_V * CAMERA_ASPECT;
export const OVERVIEW_YAW = -0.45;
export const UP: Vec3 = { x: 0, y: 1, z: 0 };

export function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(t: number): number {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  return x * x * (3 - 2 * x);
}

export function easeOut(t: number): number {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bezierX = (s: number) => 0.66 * s * (1 - s) * (1 - s) + 1.08 * s * s * (1 - s) + s * s * s;
  const bezierY = (s: number) => 3 * s - 3 * s * s + s * s * s;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i += 1) {
    const mid = (lo + hi) / 2;
    if (bezierX(mid) < x) lo = mid;
    else hi = mid;
  }
  return bezierY((lo + hi) / 2);
}

export function add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function scale(v: Vec3, k: number): Vec3 {
  return { x: v.x * k, y: v.y * k, z: v.z * k };
}

export function lerpVec(a: Vec3, b: Vec3, t: number): Vec3 {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) };
}

export function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

export function directionFrom(yaw: number, pitch: number): Vec3 {
  const cp = Math.cos(pitch);
  return { x: Math.sin(yaw) * cp, y: Math.sin(pitch), z: Math.cos(yaw) * cp };
}

export function blendPose(a: CameraState, b: CameraState, t: number): CameraState {
  return {
    position: lerpVec(a.position, b.position, t),
    target: lerpVec(a.target, b.target, t),
    fov: lerp(a.fov, b.fov, t),
  };
}

export function blendSpherical(a: CameraState, b: CameraState, t: number): CameraState {
  const target = lerpVec(a.target, b.target, t);
  const offA = { x: a.position.x - a.target.x, y: a.position.y - a.target.y, z: a.position.z - a.target.z };
  const offB = { x: b.position.x - b.target.x, y: b.position.y - b.target.y, z: b.position.z - b.target.z };
  const distA = Math.hypot(offA.x, offA.y, offA.z) || 1;
  const distB = Math.hypot(offB.x, offB.y, offB.z) || 1;
  const yawA = Math.atan2(offA.x, offA.z);
  let yawDelta = Math.atan2(offB.x, offB.z) - yawA;
  if (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
  if (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
  const pitchA = Math.asin(Math.min(Math.max(offA.y / distA, -1), 1));
  const pitchB = Math.asin(Math.min(Math.max(offB.y / distB, -1), 1));
  const yaw = yawA + yawDelta * t;
  const pitch = Math.min(Math.max(lerp(pitchA, pitchB, t), (30 * Math.PI) / 180), (40 * Math.PI) / 180);
  const distance = lerp(distA, distB, t);
  const cp = Math.cos(pitch);
  return {
    position: { x: target.x + Math.sin(yaw) * cp * distance, y: target.y + Math.sin(pitch) * distance, z: target.z + Math.cos(yaw) * cp * distance },
    target,
    fov: lerp(a.fov, b.fov, t),
  };
}

export function shiftTarget(state: CameraState, dxFrame: number): CameraState {
  const forward = normalize(scale(state.position, -1));
  const right = normalize(cross(forward, UP));
  const distance = Math.hypot(
    state.position.x - state.target.x,
    state.position.y - state.target.y,
    state.position.z - state.target.z,
  );
  const worldShift = (dxFrame * distance * TAN_HALF_H) / 0.5;
  const target = add(state.target, scale(right, worldShift));
  return { position: add(state.position, scale(right, worldShift)), target, fov: state.fov };
}

export function projectPoint(camera: CameraState, point: Vec3): { x: number; y: number; z: number } {
  const d = {
    x: camera.target.x - camera.position.x,
    y: camera.target.y - camera.position.y,
    z: camera.target.z - camera.position.z,
  };
  const len = Math.hypot(d.x, d.y, d.z) || 1;
  const f = { x: d.x / len, y: d.y / len, z: d.z / len };
  const right = normalize(cross(f, UP));
  const up = cross(right, f);
  const rel = {
    x: point.x - camera.position.x,
    y: point.y - camera.position.y,
    z: point.z - camera.position.z,
  };
  const depth = rel.x * f.x + rel.y * f.y + rel.z * f.z;
  const tanV = Math.tan(((camera.fov / 2) * Math.PI) / 180);
  const tanH = tanV * CAMERA_ASPECT;
  const sx = (rel.x * right.x + rel.y * right.y + rel.z * right.z) / (depth * tanH);
  const sy = (rel.x * up.x + rel.y * up.y + rel.z * up.z) / (depth * tanV);
  return { x: sx * 0.5 + 0.5, y: sy * 0.5 + 0.5, z: depth };
}
