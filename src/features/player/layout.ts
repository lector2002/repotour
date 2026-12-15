import { graphlib, layout } from "@dagrejs/dagre";
import type { Module, ModuleEdge } from "@/contracts";

export const NODE_WIDTH = 200;
export const NODE_HEIGHT = 64;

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
