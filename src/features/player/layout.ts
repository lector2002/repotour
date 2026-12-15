import { graphlib, layout } from "@dagrejs/dagre";
import type { Module, ModuleEdge } from "@/contracts";

export const NODE_WIDTH = 200;
export const NODE_HEIGHT = 64;

export type NodeBox = { id: string; x: number; y: number; width: number; height: number };
export type Viewport = { width: number; height: number };

function bounds(boxes: NodeBox[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const box of boxes) {
    minX = Math.min(minX, box.x);
    minY = Math.min(minY, box.y);
    maxX = Math.max(maxX, box.x + box.width);
    maxY = Math.max(maxY, box.y + box.height);
  }
  return { minX, minY, maxX, maxY };
}

export function zoomFor(boxes: NodeBox[], viewport: Viewport, padding = 0.03): number {
  if (boxes.length === 0 || viewport.width <= 0 || viewport.height <= 0) return 0;
  const box = bounds(boxes);
  const usableWidth = viewport.width * (1 - padding * 2);
  const usableHeight = viewport.height * (1 - padding * 2);
  const zoom = Math.min(usableWidth / Math.max(1, box.maxX - box.minX), usableHeight / Math.max(1, box.maxY - box.minY));
  return Number.isFinite(zoom) ? zoom : 0;
}

export function centerDistance(a: NodeBox, b: NodeBox): number {
  const ax = a.x + a.width / 2;
  const ay = a.y + a.height / 2;
  const bx = b.x + b.width / 2;
  const by = b.y + b.height / 2;
  return Math.hypot(ax - bx, ay - by);
}

export function visibleNeighborhood(
  currentId: string,
  neighborIds: string[],
  boxes: Map<string, NodeBox>,
  viewport: Viewport,
  minZoom: number,
): string[] {
  const current = boxes.get(currentId);
  if (!current) return [];
  const ordered = neighborIds
    .map((id) => boxes.get(id))
    .filter((box): box is NodeBox => Boolean(box))
    .sort((a, b) => centerDistance(current, a) - centerDistance(current, b));

  const chosen = [current];
  for (const box of ordered) {
    const candidate = [...chosen, box];
    if (zoomFor(candidate, viewport) < minZoom) continue;
    chosen.push(box);
  }
  return chosen.map((box) => box.id);
}

export function layoutModules(modules: Module[], edges: ModuleEdge[]): Map<string, { x: number; y: number }> {
  const graph = new graphlib.Graph();
  graph.setGraph({ rankdir: "LR", nodesep: 42, ranksep: 96, marginx: 24, marginy: 24 });
  graph.setDefaultEdgeLabel(() => ({}));

  for (const module of modules) {
    graph.setNode(module.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  }

  const seen = new Set<string>();
  for (const edge of edges) {
    if (edge.from === edge.to) continue;
    const key = `${edge.from}->${edge.to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (graph.hasNode(edge.from) && graph.hasNode(edge.to)) graph.setEdge(edge.from, edge.to);
  }

  layout(graph);

  const positions = new Map<string, { x: number; y: number }>();
  for (const module of modules) {
    const node = graph.node(module.id) as { x?: number; y?: number } | undefined;
    if (!node || node.x === undefined || node.y === undefined) continue;
    positions.set(module.id, { x: node.x - NODE_WIDTH / 2, y: node.y - NODE_HEIGHT / 2 });
  }
  return positions;
}
