import { graphlib, layout } from "@dagrejs/dagre";
import type { Module, ModuleEdge } from "@/contracts";

export const NODE_WIDTH = 200;
export const NODE_HEIGHT = 64;

const RANK_GAP = 36;
const NODE_GAP = 16;
const MAX_RANKS = 3;
const MIN_FIT_ZOOM = 0.93;
const REFERENCE_FRAME = { width: 807, height: 732 };
const FIT_PADDING = 0.08;

export type NodeBox = { id: string; x: number; y: number; width: number; height: number };
export type Viewport = { width: number; height: number };
export type ViewportTransform = { x: number; y: number; zoom: number };
export type FitArea = { x: number; y: number; width: number; height: number };

export const NARROW_PADDING = 16;
export const NARROW_BUTTON = 44;
export const NARROW_MIN_ZOOM = 0.5;
export const NARROW_MAX_ZOOM = 0.75;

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
): ViewportTransform | null {
  if (boxes.length === 0 || viewport.width <= 0 || viewport.height <= 0) return null;
  const box = bounds(boxes);
  const width = Math.max(1, box.maxX - box.minX);
  const height = Math.max(1, box.maxY - box.minY);
  const zoom = Math.min(
    (viewport.width * (1 - padding * 2)) / width,
    (viewport.height * (1 - padding * 2)) / height,
    maxZoom,
  );
  return {
    zoom,
    x: viewport.width / 2 - ((box.minX + box.maxX) / 2) * zoom,
    y: viewport.height / 2 - ((box.minY + box.maxY) / 2) * zoom,
  };
}

export function centerViewport(box: NodeBox, viewport: Viewport, zoom: number): ViewportTransform {
  return {
    zoom,
    x: viewport.width / 2 - (box.x + box.width / 2) * zoom,
    y: viewport.height / 2 - (box.y + box.height / 2) * zoom,
  };
}

export function fitArea(boxes: NodeBox[], area: FitArea, maxZoom = 1): ViewportTransform | null {
  if (boxes.length === 0 || area.width <= 0 || area.height <= 0) return null;
  const box = bounds(boxes);
  const width = Math.max(1, box.maxX - box.minX);
  const height = Math.max(1, box.maxY - box.minY);
  const zoom = Math.min(area.width / width, area.height / height, maxZoom);
  return {
    zoom,
    x: area.x + (area.width - width * zoom) / 2 - box.minX * zoom,
    y: area.y + (area.height - height * zoom) / 2 - box.minY * zoom,
  };
}

export function fitNeighborhood(
  currentId: string,
  neighborIds: string[],
  boxes: Map<string, NodeBox>,
  area: FitArea,
  minZoom: number,
  maxZoom: number,
): { transform: ViewportTransform | null; ids: string[] } {
  const current = boxes.get(currentId);
  if (!current) return { transform: null, ids: [] };
  const ordered = neighborIds
    .filter((id) => id !== currentId)
    .map((id) => boxes.get(id))
    .filter((box): box is NodeBox => Boolean(box))
    .sort((a, b) => centerDistance(current, a) - centerDistance(current, b));
  const chosen = [current];
  for (const box of ordered) {
    const fit = fitArea([...chosen, box], area, maxZoom);
    if (!fit || fit.zoom < minZoom) continue;
    chosen.push(box);
  }
  return { transform: fitArea(chosen, area, maxZoom), ids: chosen.map((box) => box.id) };
}

export function stripArea(width: number, height: number): FitArea {
  return {
    x: NARROW_PADDING,
    y: NARROW_PADDING,
    width: Math.max(1, width - NARROW_PADDING * 2 - NARROW_BUTTON),
    height: Math.max(1, height - NARROW_PADDING * 2),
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

function rankColumns(modules: Module[], edges: ModuleEdge[]): string[][] {
  const graph = new graphlib.Graph();
  graph.setGraph({ rankdir: "LR", nodesep: 24, ranksep: 160, marginx: 0, marginy: 0 });
  graph.setDefaultEdgeLabel(() => ({}));

  for (const module of modules) {
    graph.setNode(module.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  }

  const imports = edges.filter((edge) => edge.kind === "import");
  const routing = imports.length > 0 ? imports : edges;
  const seen = new Set<string>();
  for (const edge of routing) {
    if (edge.from === edge.to) continue;
    const key = `${edge.from}->${edge.to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (graph.hasNode(edge.from) && graph.hasNode(edge.to)) graph.setEdge(edge.from, edge.to);
  }

  layout(graph);

  const placed = modules
    .map((module) => {
      const node = graph.node(module.id) as { x?: number; y?: number } | undefined;
      return { id: module.id, x: node?.x ?? 0, y: node?.y ?? 0 };
    })
    .sort((a, b) => a.x - b.x || a.y - b.y);

  const rankValues = [...new Set(placed.map((entry) => Math.round(entry.x)))].sort((a, b) => a - b);
  const columns = new Map<number, string[]>();
  for (const entry of placed) {
    const rank = rankValues.indexOf(Math.round(entry.x));
    const column = columns.get(rank) ?? [];
    column.push(entry.id);
    columns.set(rank, column);
  }
  return [...columns.entries()].sort((a, b) => a[0] - b[0]).map(([, column]) => column);
}

function columnsToBoxes(columns: string[][]): NodeBox[] {
  const tallest = Math.max(...columns.map((column) => column.length), 1);
  const boxes: NodeBox[] = [];
  columns.forEach((column, index) => {
    const offset = ((tallest - column.length) * (NODE_HEIGHT + NODE_GAP)) / 2;
    column.forEach((id, row) => {
      boxes.push({
        id,
        x: index * (NODE_WIDTH + RANK_GAP),
        y: offset + row * (NODE_HEIGHT + NODE_GAP),
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
      });
    });
  });
  return boxes;
}

function splitBalanced(columns: string[][], groups: number): string[][] {
  const total = columns.reduce((sum, column) => sum + column.length, 0);
  const result: string[][] = [];
  let cursor = 0;
  let used = 0;
  for (let index = 0; index < groups; index += 1) {
    const target = (total * (index + 1)) / groups;
    const bucket: string[] = [];
    while (cursor < columns.length - (groups - index - 1)) {
      const size = columns[cursor]?.length ?? 0;
      if (bucket.length > 0 && used + size > target + 0.5) break;
      bucket.push(...(columns[cursor] ?? []));
      used += size;
      cursor += 1;
    }
    result.push(bucket);
  }
  return result.filter((bucket) => bucket.length > 0);
}

function referenceZoom(columns: string[][]): number {
  const next = fitViewport(columnsToBoxes(columns), REFERENCE_FRAME, FIT_PADDING, 1);
  return next ? next.zoom : 0;
}

function bestColumns(columns: string[][]): string[][] {
  const maxGroups = Math.min(MAX_RANKS, columns.length);
  let widest = columns;
  let widestZoom = -1;
  for (let groups = maxGroups; groups >= 1; groups -= 1) {
    const candidate = splitBalanced(columns, groups);
    const zoom = referenceZoom(candidate);
    if (zoom > widestZoom) {
      widest = candidate;
      widestZoom = zoom;
    }
    if (zoom >= MIN_FIT_ZOOM) return candidate;
  }
  return widest;
}

export function layoutModules(modules: Module[], edges: ModuleEdge[]): Map<string, { x: number; y: number }> {
  const positions = new Map<string, { x: number; y: number }>();
  for (const box of columnsToBoxes(bestColumns(rankColumns(modules, edges)))) {
    positions.set(box.id, { x: box.x, y: box.y });
  }
  return positions;
}
