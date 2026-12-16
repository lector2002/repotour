export type Vec3 = { x: number; y: number; z: number };

export type WorldLayout = {
  positions: Vec3[];
  pathPoints: Vec3[];
  flowPath: Vec3[];
  visitor: Vec3;
  stationFractions: number[];
};

export const OBJECT_SPACING = 5;
export const OBJECT_RADIUS = 1.35;
export const PATH_WIDTH = 0.7;

const CENTER = { x: 0, z: 0 };
const S_AMPLITUDE = 3.4;
const VISITOR_OFFSET = 4.5;
const LEAD_POINTS = 5;

function curvePoint(count: number, t: number): Vec3 {
  const total = Math.min(Math.max(Math.round(count), 1), 7);
  if (total <= 1) return { x: 0, y: 0, z: 0 };
  const span = (total - 1) * OBJECT_SPACING;
  const amplitude = total > 3 ? S_AMPLITUDE : S_AMPLITUDE * 0.5;
  return {
    x: -span / 2 + t * span,
    y: 0,
    z: Math.sin(t * Math.PI) * amplitude,
  };
}

function pathFor(count: number): Vec3[] {
  if (count < 2) return [];
  const total = Math.min(Math.max(Math.round(count), 1), 7);
  const points: Vec3[] = [];
  const samples = 24;
  for (let index = 0; index < total - 1; index += 1) {
    for (let s = 0; s < samples; s += 1) {
      points.push(curvePoint(total, (index + s / samples) / (total - 1)));
    }
  }
  points.push(curvePoint(total, 1));
  return points;
}

function leadIn(pathPoints: Vec3[]): { visitor: Vec3; flowPath: Vec3[] } {
  if (pathPoints.length < 2) return { visitor: { x: 0, y: 0, z: 0 }, flowPath: [...pathPoints] };
  const first = pathPoints[0]!;
  const second = pathPoints[1]!;
  let dx = second.x - first.x;
  let dz = second.z - first.z;
  const len = Math.hypot(dx, dz) || 1;
  dx /= len;
  dz /= len;
  const visitor: Vec3 = { x: first.x - dx * VISITOR_OFFSET, y: 0, z: first.z - dz * VISITOR_OFFSET };
  const flowPath: Vec3[] = [];
  for (let index = 0; index <= LEAD_POINTS; index += 1) {
    const t = index / LEAD_POINTS;
    flowPath.push({
      x: visitor.x + (first.x - visitor.x) * t,
      y: 0,
      z: visitor.z + (first.z - visitor.z) * t,
    });
  }
  for (let index = 1; index < pathPoints.length; index += 1) flowPath.push(pathPoints[index]!);
  return { visitor, flowPath };
}

function fractionOf(pathPoints: Vec3[], target: Vec3): number {
  let best = 0;
  let bestDist = Infinity;
  for (let index = 0; index < pathPoints.length; index += 1) {
    const point = pathPoints[index]!;
    const dist = Math.hypot(point.x - target.x, point.z - target.z);
    if (dist < bestDist) {
      bestDist = dist;
      best = index / (pathPoints.length - 1);
    }
  }
  return best;
}

export function layoutWorld(count: number, flowStopIndexes: number[] = []): WorldLayout {
  const total = Math.min(Math.max(Math.round(count), 1), 7);
  const positions: Vec3[] = [];
  if (total === 1) {
    positions.push({ x: 0, y: 0, z: 0 });
  } else {
    for (let index = 0; index < total; index += 1) {
      positions.push(curvePoint(total, index / (total - 1)));
    }
  }
  const pathPoints = pathFor(total);
  const { visitor, flowPath } = leadIn(pathPoints);
  const stationFractions = flowStopIndexes.map((index) =>
    positions[index] ? fractionOf(flowPath, positions[index]!) : 0,
  );
  return { positions, pathPoints, flowPath, visitor, stationFractions };
}

export function layoutBounds(positions: Vec3[]): { minX: number; maxX: number; minZ: number; maxZ: number; centerX: number; centerZ: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of positions) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  if (positions.length === 0) {
    return { minX: 0, maxX: 0, minZ: 0, maxZ: 0, centerX: 0, centerZ: 0 };
  }
  return { minX, maxX, minZ, maxZ, centerX: (minX + maxX) / 2, centerZ: (minZ + maxZ) / 2 };
}

export function storySet(): { actor: Vec3; building: Vec3 } {
  return { actor: { x: -34, y: 0, z: 4 }, building: { x: -22, y: 0, z: 2 } };
}

export function pathSampleAt(pathPoints: Vec3[], t: number): { position: Vec3; tangent: Vec3 } {
  if (pathPoints.length === 0) return { position: { x: 0, y: 0, z: 0 }, tangent: { x: 1, y: 0, z: 0 } };
  const clamped = Math.min(Math.max(t, 0), 1);
  const scaled = clamped * (pathPoints.length - 1);
  const index = Math.min(Math.floor(scaled), pathPoints.length - 2);
  const local = scaled - index;
  const a = pathPoints[index]!;
  const b = pathPoints[index + 1]!;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  return {
    position: { x: a.x + dx * local, y: 0, z: a.z + dz * local },
    tangent: { x: dx / len, y: 0, z: dz / len },
  };
}

export { CENTER };
