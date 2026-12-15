import { graphlib, layout } from "@dagrejs/dagre";
import type { Module, ModuleEdge } from "@/contracts";

export const NODE_WIDTH = 200;
export const NODE_HEIGHT = 64;

const COLUMN_GAP = 40;
const ROW_GAP = 16;
const MAX_ROWS = 7;
const MAX_COLUMNS = 4;
const REFERENCE_VIEWPORT: Viewport = { width: 807, height: 692 };

export type NodeBox = { id: string; x: number; y: number; width: number; height: number };
export type Viewport = { width: number; height: number };
export type ViewportTransform = { x: number; y: number; zoom: number };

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

export function fitViewport(
  boxes: NodeBox[],
  viewport: Viewport,
  padding = 0.08,
  maxZoom = 1,
  insets: { right?: number; bottom?: number } = {},
): ViewportTransform | null {
  if (boxes.length === 0 || viewport.width <= 0 || viewport.height <= 0) return null;
  const box = bounds(boxes);
  const width = Math.max(1, box.maxX - box.minX);
  const height = Math.max(1, box.maxY - box.minY);
  const left = viewport.width * padding;
  const top = viewport.height * padding;
  const right = viewport.width * padding + (insets.right ?? 0);
  const bottom = viewport.height * padding + (insets.bottom ?? 0);
  const zoom = Math.min(
    (viewport.width - left - right) / width,
    (viewport.height - top - bottom) / height,
    maxZoom,
  );
  return {
    zoom,
    x: left + (viewport.width - left - right - width * zoom) / 2 - box.minX * zoom,
    y: top + (viewport.height - top - bottom - height * zoom) / 2 - box.minY * zoom,
  };
}

export function centerViewport(box: NodeBox, viewport: Viewport, zoom: number): ViewportTransform {
  return {
    zoom,
    x: viewport.width / 2 - (box.x + box.width / 2) * zoom,
    y: viewport.height / 2 - (box.y + box.height / 2) * zoom,
  };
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

function rankOrder(modules: Module[], edges: ModuleEdge[]): string[] {
  const graph = new graphlib.Graph();
  graph.setGraph({ rankdir: "LR", nodesep: 42, ranksep: 96, marginx: 0, marginy: 0 });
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

  const placed: { id: string; x: number; y: number }[] = [];
  for (const module of modules) {
    const node = graph.node(module.id) as { x?: number; y?: number } | undefined;
    if (!node || node.x === undefined || node.y === undefined) continue;
    placed.push({ id: module.id, x: node.x, y: node.y });
  }
  placed.sort((a, b) => a.x - b.x || a.y - b.y);
  const ordered = placed.map((entry) => entry.id);
  for (const module of modules) {
    if (!ordered.includes(module.id)) ordered.push(module.id);
  }
  return ordered;
}

function columnCount(count: number): number {
  if (count <= 3) return 1;
  return Math.min(MAX_COLUMNS, Math.max(2, Math.ceil(count / MAX_ROWS)));
}

function splitEven(ids: string[], columns: number): string[][] {
  const base = Math.floor(ids.length / columns);
  const extra = ids.length % columns;
  const chunks: string[][] = [];
  let cursor = 0;
  for (let column = 0; column < columns; column += 1) {
    const size = base + (column < extra ? 1 : 0);
    chunks.push(ids.slice(cursor, cursor + size));
    cursor += size;
  }
  return chunks;
}

function boxesOf(chunks: string[][]): NodeBox[] {
  const tallest = Math.max(...chunks.map((chunk) => chunk.length), 1);
  const boxes: NodeBox[] = [];
  chunks.forEach((chunk, column) => {
    const offset = (tallest - chunk.length) / 2;
    chunk.forEach((id, row) => {
      boxes.push({
        id,
        x: column * (NODE_WIDTH + COLUMN_GAP),
        y: (offset + row) * (NODE_HEIGHT + ROW_GAP),
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
      });
    });
  });
  return boxes;
}

function scoreChunks(chunks: string[][], viewport: Viewport): number {
  const boxes = boxesOf(chunks);
  const zoom = zoomFor(boxes, viewport, 0.08);
  const widest = Math.max(...chunks.map((chunk) => chunk.length), 1);
  const balance = widest === 0 ? 1 : Math.min(...chunks.map((chunk) => chunk.length)) / widest;
  return Math.min(1, zoom) + balance * 0.02;
}

function bestChunks(ordered: string[], viewport: Viewport): string[][] {
  let best = splitEven(ordered, columnCount(ordered.length));
  let bestScore = scoreChunks(best, viewport);
  for (let columns = 1; columns <= MAX_COLUMNS; columns += 1) {
    const chunks = splitEven(ordered, columns);
    const score = scoreChunks(chunks, viewport);
    if (score > bestScore + 0.01) {
      best = chunks;
      bestScore = score;
    }
  }
  return best;
}

export function layoutModules(
  modules: Module[],
  edges: ModuleEdge[],
  viewport: Viewport = REFERENCE_VIEWPORT,
): Map<string, { x: number; y: number }> {
  const ordered = rankOrder(modules, edges);
  const positions = new Map<string, { x: number; y: number }>();
  for (const box of boxesOf(bestChunks(ordered, viewport))) {
    positions.set(box.id, { x: box.x, y: box.y });
  }
  return positions;
}
