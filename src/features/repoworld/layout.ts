import type { LayerKind } from "./types";
import { layerId } from "./simulate";

export type Row = "home" | "in" | "out";

export type Placed = { id: string; x: number; z: number; row: Row };

export const IN_Z = 2.0;
export const OUT_Z = -2.2;
export const AISLE_Z = -0.1;
export const GAP = 2.9;
export const HOUSE_POS = { x: -5.4, z: AISLE_Z };
export const FLOOR_X0 = -1.6;

// Requests go left to right along the front row; answers come back right to left along the back row.
export function layoutWorld(chain: LayerKind[]): Placed[] {
  const placed: Placed[] = [{ id: "house", x: HOUSE_POS.x, z: HOUSE_POS.z, row: "home" }];
  const front = ["app", "handle", "router", ...chain.map((kind, index) => layerId(kind, index)), "final"];
  front.forEach((id, index) => placed.push({ id, x: index * GAP, z: IN_Z, row: "in" }));
  ["fresh", "etag", "send"].forEach((id, index) => placed.push({ id, x: (index + 1) * GAP, z: OUT_Z, row: "out" }));
  return placed;
}

export function worldBounds(placed: Placed[]): { x0: number; x1: number; z0: number; z1: number } {
  const xs = placed.map((p) => p.x);
  return { x0: Math.min(...xs) - 2.2, x1: Math.max(...xs) + 1.8, z0: OUT_Z - 2.0, z1: IN_Z + 2.0 };
}

export function routerZone(placed: Placed[]): { x0: number; x1: number } {
  const router = placed.find((p) => p.id === "router")!;
  const final = placed.find((p) => p.id === "final")!;
  return { x0: router.x - GAP / 2, x1: final.x + GAP / 2 };
}
