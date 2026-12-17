import type { SimpleScene } from "@/contracts";

export type Point3 = { x: number; y: number; z: number };

export type LayoutStation = { id: string; x: number; z: number };

export type Arrow = { from: string; to: string; points: Point3[] };

export type SceneLayout = {
  stations: LayoutStation[];
  arrows: Arrow[];
  stepArrows: (Arrow | null)[];
};

export const GAP = 4;
export const ARROW_Y = 0.05;
export const BALL_Y = 0.4;

const EDGE = 1;
const NEIGHBOUR_OFFSET = 0.6;
export const LANE_Z = 3;

type SceneInput = Pick<SimpleScene, "stations" | "steps">;

function pairKey(from: string, to: string): string {
  return `${from}\u0000${to}`;
}

function buildArrow(
  from: string,
  to: string,
  indexById: Map<string, number>,
  stations: LayoutStation[],
  pairs: Set<string>,
): Arrow {
  const ia = indexById.get(from) ?? 0;
  const ib = indexById.get(to) ?? 0;
  const a = stations[ia]!;
  const b = stations[ib]!;
  const rightward = ib > ia;
  if (Math.abs(ib - ia) === 1) {
    const both = pairs.has(pairKey(from, to)) && pairs.has(pairKey(to, from));
    const z = both ? (rightward ? NEIGHBOUR_OFFSET : -NEIGHBOUR_OFFSET) : 0;
    const dir = rightward ? 1 : -1;
    return {
      from,
      to,
      points: [
        { x: a.x + dir * EDGE, y: ARROW_Y, z },
        { x: b.x - dir * EDGE, y: ARROW_Y, z },
      ],
    };
  }
  const lane = rightward ? LANE_Z : -LANE_Z;
  const edge = rightward ? EDGE : -EDGE;
  return {
    from,
    to,
    points: [
      { x: a.x, y: ARROW_Y, z: edge },
      { x: a.x, y: ARROW_Y, z: lane },
      { x: b.x, y: ARROW_Y, z: lane },
      { x: b.x, y: ARROW_Y, z: edge },
    ],
  };
}

export function layoutScene(scene: SceneInput): SceneLayout {
  const order: string[] = [];
  for (const step of scene.steps) {
    if (!order.includes(step.station)) order.push(step.station);
  }
  for (const station of scene.stations) {
    if (!order.includes(station.id)) order.push(station.id);
  }
  const n = order.length;
  const stations: LayoutStation[] = order.map((id, index) => ({
    id,
    x: (index - (n - 1) / 2) * GAP,
    z: 0,
  }));
  const indexById = new Map(stations.map((station, index) => [station.id, index]));

  const pairs = new Set<string>();
  for (let index = 1; index < scene.steps.length; index += 1) {
    const from = scene.steps[index - 1]!.station;
    const to = scene.steps[index]!.station;
    if (from !== to) pairs.add(pairKey(from, to));
  }

  const arrows: Arrow[] = [];
  const byPair = new Map<string, Arrow>();
  const stepArrows: (Arrow | null)[] = [null];
  for (let index = 1; index < scene.steps.length; index += 1) {
    const from = scene.steps[index - 1]!.station;
    const to = scene.steps[index]!.station;
    if (from === to) {
      stepArrows.push(null);
      continue;
    }
    const key = pairKey(from, to);
    let arrow = byPair.get(key);
    if (!arrow) {
      arrow = buildArrow(from, to, indexById, stations, pairs);
      byPair.set(key, arrow);
      arrows.push(arrow);
    }
    stepArrows.push(arrow);
  }

  return { stations, arrows, stepArrows };
}

export function arrowForStep(layout: SceneLayout, stepIndex: number): Arrow | null {
  return layout.stepArrows[stepIndex] ?? null;
}

export function isLaneArrow(arrow: Arrow): boolean {
  return arrow.points.length > 2;
}

type BallScene = Pick<SimpleScene, "stations" | "steps">;

export function ballLabel(scene: BallScene, stepIndex: number): string {
  const kindById = new Map(scene.stations.map((station) => [station.id, station.kind]));
  const seen = new Set<string>();
  for (let index = 0; index <= stepIndex; index += 1) {
    const id = scene.steps[index]?.station ?? "";
    if (kindById.get(id) === "answer") return "the answer";
    if (index > 0 && seen.has(id)) return "the answer";
    seen.add(id);
  }
  return "your request";
}

const FRAME_MARGIN = 2;

export function cameraFrame(layout: SceneLayout, stepIndex: number, baseWidth: number): { centerX: number; width: number } {
  const xs = layout.stations.map((station) => station.x);
  const wholeRow = () => {
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    return { centerX: (minX + maxX) / 2, width: maxX - minX + FRAME_MARGIN * 2 };
  };
  if (stepIndex <= 0) {
    const frame = wholeRow();
    return { centerX: frame.centerX, width: Math.max(frame.width, baseWidth) };
  }
  const arrow = arrowForStep(layout, stepIndex);
  if (arrow && isLaneArrow(arrow)) {
    const from = layout.stations.find((station) => station.id === arrow.from);
    const to = layout.stations.find((station) => station.id === arrow.to);
    const minX = Math.min(from?.x ?? 0, to?.x ?? 0);
    const maxX = Math.max(from?.x ?? 0, to?.x ?? 0);
    const width = maxX - minX + FRAME_MARGIN * 2;
    return { centerX: (minX + maxX) / 2, width: Math.max(width, baseWidth) };
  }
  const activeId = activeStationId(layout, stepIndex);
  const active = layout.stations.find((station) => station.id === activeId);
  return { centerX: active?.x ?? 0, width: baseWidth };
}

function activeStationId(layout: SceneLayout, stepIndex: number): string | null {
  const arrows = layout.stepArrows;
  const arrow = arrows[stepIndex];
  if (arrow) return arrow.to;
  if (stepIndex <= 0) return arrows[1]?.from ?? null;
  return arrows[stepIndex - 1]?.to ?? null;
}

export function ballPoint(arrow: Arrow, t: number): Point3 {
  const points = arrow.points;
  const first = points[0] ?? { x: 0, y: ARROW_Y, z: 0 };
  if (points.length < 2) return { ...first, y: BALL_Y };
  const lengths: number[] = [];
  let total = 0;
  for (let index = 0; index < points.length - 1; index += 1) {
    const a = points[index]!;
    const b = points[index + 1]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    lengths.push(length);
    total += length;
  }
  const k = Math.min(Math.max(t, 0), 1);
  if (total === 0) return { ...first, y: BALL_Y };
  let distance = k * total;
  for (let index = 0; index < lengths.length; index += 1) {
    const length = lengths[index]!;
    if (distance <= length || index === lengths.length - 1) {
      const local = length > 0 ? Math.min(distance / length, 1) : 1;
      const a = points[index]!;
      const b = points[index + 1]!;
      return {
        x: a.x + (b.x - a.x) * local,
        y: BALL_Y,
        z: a.z + (b.z - a.z) * local,
      };
    }
    distance -= length;
  }
  const last = points[points.length - 1]!;
  return { x: last.x, y: BALL_Y, z: last.z };
}
