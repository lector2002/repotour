import type { Edge } from "@xyflow/react";
import type { TourSpec } from "@/contracts";
import { NODE_HEIGHT, NODE_WIDTH } from "./layout";
import type { ModuleFlowNode } from "./ModuleNode";

export type EdgeData = { kind: "import" | "flow"; active: boolean };

export function neighborhood(spec: TourSpec, moduleId: string): string[] {
  const ids = [moduleId];
  for (const edge of spec.moduleEdges) {
    const other = edge.from === moduleId ? edge.to : edge.to === moduleId ? edge.from : null;
    if (other && !ids.includes(other)) ids.push(other);
  }
  return ids;
}

export function buildNodes(
  spec: TourSpec,
  positions: Map<string, { x: number; y: number }>,
  stepIndex: number,
  glowModuleId: string | null | undefined,
  openId: string | null,
  onToggle: (moduleId: string) => void,
  visibleIds: string[] | null = null,
): ModuleFlowNode[] {
  const step = spec.steps[stepIndex];
  const currentModule = glowModuleId ?? step?.moduleId;
  return spec.modules.map<ModuleFlowNode>((module) => {
    const position = positions.get(module.id) ?? { x: 0, y: 0 };
    return {
      id: module.id,
      type: "module",
      position,
      draggable: false,
      selectable: false,
      hidden: visibleIds !== null && !visibleIds.includes(module.id),
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
      data: {
        moduleId: module.id,
        name: module.name,
        fileCount: module.files.length,
        active: module.id === currentModule,
        open: module.id === openId,
        onToggle: () => onToggle(module.id),
      },
    };
  });
}

export function buildEdges(
  spec: TourSpec,
  stepIndex: number,
  reduced: boolean,
  visibleIds: string[] | null = null,
): Edge<EdgeData>[] {
  const step = spec.steps[stepIndex];
  const activeEdge = step?.edge;
  const seen = new Set<string>();
  const edges: Edge<EdgeData>[] = [];

  for (const edge of spec.moduleEdges) {
    const key = `${edge.from}->${edge.to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const active = Boolean(activeEdge && edge.from === activeEdge.from && edge.to === activeEdge.to);
    const hidden =
      visibleIds !== null && (!visibleIds.includes(edge.from) || !visibleIds.includes(edge.to));
    edges.push({
      id: `edge-${edge.from}-${edge.to}`,
      source: edge.from,
      target: edge.to,
      type: "smoothstep",
      data: { kind: edge.kind, active },
      selectable: false,
      focusable: false,
      hidden,
      animated: active && !reduced,
      style: active
        ? { stroke: "var(--color-accent)", strokeWidth: 1.5, strokeDasharray: "6 5", opacity: 0.85 }
        : { stroke: "var(--color-muted)", strokeWidth: 1, opacity: 0.2 },
    });
  }
  return edges;
}
