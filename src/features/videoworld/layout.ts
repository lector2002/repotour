import * as THREE from "three";

export const FRAME_W = 1920;
export const FRAME_H = 1080;
export const SAFE = { x: FRAME_W * 0.08, y: FRAME_H * 0.08, w: FRAME_W * 0.84, h: FRAME_H * 0.84 };

export type Rect = { x: number; y: number; w: number; h: number };

export const ROAD_Z = 1.2;
export const HOUSE_X = -6.4;
export const FLOOR = { x0: 0, x1: 14.2, z0: -4.2, z1: 4.2 };
export const STATION_Z = -1.5;
export const STATION_SCALE = 1.3;
export const BOARD = { x0: -8.6, x1: 14.6, z0: -5, z1: 5 };
export const WORLD_TOP = 4.4;

export const GATE_OUT = new THREE.Vector3(-2.2, 1.3, ROAD_Z);
export const GATE_IN = new THREE.Vector3(1.4, 1.35, ROAD_Z);
export const HOUSE_DOOR = new THREE.Vector3(HOUSE_X + 2.1, 1.35, ROAD_Z);
export const HOUSE_INSIDE = new THREE.Vector3(HOUSE_X + 0.6, 1.1, ROAD_Z);

const STATION_CENTER = 7.4;
const STATION_SPAN = 10.8;
const STATION_GAP = 4.4;

export function stationXs(count: number): number[] {
  if (count <= 1) return count === 1 ? [STATION_CENTER] : [];
  const gap = Math.min(STATION_GAP, STATION_SPAN / (count - 1));
  const first = STATION_CENTER - (gap * (count - 1)) / 2;
  return Array.from({ length: count }, (_, index) => first + index * gap);
}

export function project(point: THREE.Vector3, camera: THREE.Camera): { x: number; y: number } {
  const v = point.clone().project(camera);
  return { x: (v.x * 0.5 + 0.5) * FRAME_W, y: (-v.y * 0.5 + 0.5) * FRAME_H };
}

export function screenRect(object: THREE.Object3D, camera: THREE.Camera): Rect | null {
  object.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(object);
  if (box.isEmpty()) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        const p = project(new THREE.Vector3(x, y, z), camera);
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      }
    }
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

export function insideSafe(rect: Rect): boolean {
  return rect.x >= SAFE.x - 0.5 && rect.y >= SAFE.y - 0.5 && rect.x + rect.w <= SAFE.x + SAFE.w + 0.5 && rect.y + rect.h <= SAFE.y + SAFE.h + 0.5;
}

// The camera never moves: it frames the whole board inside the safe area once.
export function fitCamera(): THREE.OrthographicCamera {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  const dir = new THREE.Vector3(0.42, 0.95, 1.3).normalize();
  camera.position.copy(dir.clone().multiplyScalar(100));
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  let minR = Infinity;
  let maxR = -Infinity;
  let minU = Infinity;
  let maxU = -Infinity;
  for (const x of [BOARD.x0, BOARD.x1]) {
    for (const y of [-0.6, WORLD_TOP]) {
      for (const z of [BOARD.z0, BOARD.z1]) {
        const p = new THREE.Vector3(x, y, z);
        minR = Math.min(minR, p.dot(right));
        maxR = Math.max(maxR, p.dot(right));
        minU = Math.min(minU, p.dot(up));
        maxU = Math.max(maxU, p.dot(up));
      }
    }
  }
  const aspect = FRAME_W / FRAME_H;
  const fill = 0.83;
  const height = Math.max(maxU - minU, (maxR - minR) / aspect) / fill;
  const center = right.clone().multiplyScalar((minR + maxR) / 2).add(up.clone().multiplyScalar((minU + maxU) / 2));
  camera.left = (-height * aspect) / 2;
  camera.right = (height * aspect) / 2;
  camera.top = height / 2;
  camera.bottom = -height / 2;
  camera.position.copy(center.clone().add(dir.clone().multiplyScalar(100)));
  camera.lookAt(center);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return camera;
}
