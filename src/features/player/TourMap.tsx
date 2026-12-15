"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BackgroundVariant,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow as useFlowInstance,
  type Edge,
  type NodeMouseHandler,
} from "@xyflow/react";
import type { TourSpec } from "@/contracts";
import { layoutModules, NODE_HEIGHT, NODE_WIDTH, visibleNeighborhood, type NodeBox } from "./layout";
import { ModuleNode, type ModuleFlowNode } from "./ModuleNode";
import { useReducedMotion } from "./useReducedMotion";

const nodeTypes = { module: ModuleNode };

const FOCUS_DURATION_MS = 650;
const OVERVIEW_PADDING = "8%";
const FOCUS_PADDING = "2%";
const MIN_FOCUS_ZOOM = 0.95;
const MAX_FOCUS_ZOOM = 1;
const COMPACT_WIDTH = 560;
const PHONE_NODE_FILL = 0.78;
const PHONE_MIN_ZOOM = 0.8;
const PHONE_MAX_ZOOM = 1.25;

type Props = {
  spec: TourSpec;
  stepIndex: number;
  glowModuleId?: string | null;
  onOpenFile: (path: string) => void;
};

type EdgeData = { kind: "import" | "flow"; active: boolean };

export function neighborhood(spec: TourSpec, moduleId: string): string[] {
  const ids = [moduleId];
  for (const edge of spec.moduleEdges) {
    const other = edge.from === moduleId ? edge.to : edge.to === moduleId ? edge.from : null;
    if (other && !ids.includes(other)) ids.push(other);
  }
  return ids;
}

function buildNodes(
  spec: TourSpec,
  positions: Map<string, { x: number; y: number }>,
  stepIndex: number,
  glowModuleId: string | null | undefined,
  openId: string | null,
  onToggle: (moduleId: string) => void,
  onOpenFile: (path: string) => void,
) {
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
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
      data: {
        moduleId: module.id,
        name: module.name,
        fileCount: module.files.length,
        description: module.description,
        files: module.files,
        active: module.id === currentModule,
        dimmed: module.id !== currentModule,
        open: module.id === openId,
        onToggle: () => onToggle(module.id),
        onOpenFile,
      },
    };
  });
}

function buildEdges(spec: TourSpec, stepIndex: number): Edge<EdgeData>[] {
  const step = spec.steps[stepIndex];
  const activeEdge = step?.edge;
  const importEdges = spec.moduleEdges
    .filter((edge) => edge.kind === "import")
    .map<Edge<EdgeData>>((edge) => ({
      id: `import-${edge.from}-${edge.to}`,
      source: edge.from,
      target: edge.to,
      data: { kind: "import", active: false },
      selectable: false,
      style: { stroke: "var(--color-border)", strokeWidth: 1 },
    }));

  const flowEdges = spec.moduleEdges
    .filter((edge) => edge.kind === "flow")
    .filter((edge) => !activeEdge || edge.from !== activeEdge.from || edge.to !== activeEdge.to)
    .map<Edge<EdgeData>>((edge, index) => ({
      id: `flow-${edge.from}-${edge.to}-${index}`,
      source: edge.from,
      target: edge.to,
      data: { kind: "flow", active: false },
      selectable: false,
      style: {
        stroke: "var(--color-accent)",
        strokeWidth: 1.5,
        strokeDasharray: "6 5",
        opacity: 0.22,
      },
    }));

  const active: Edge<EdgeData>[] = activeEdge
    ? [
        {
          id: "step-edge",
          source: activeEdge.from,
          target: activeEdge.to,
          data: { kind: "flow", active: true },
          animated: true,
          selectable: false,
          style: { stroke: "var(--color-accent)", strokeWidth: 2, strokeDasharray: "6 5", opacity: 0.9 },
        },
      ]
    : [];

  return [...importEdges, ...flowEdges, ...active];
}

function useFocusCamera(stepIndex: number, spec: TourSpec, glowModuleId: string | null | undefined) {
  const instance = useFlowInstance<ModuleFlowNode, Edge<EdgeData>>();
  const reduced = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const hasShownOverview = useRef(false);
  const fitView = useRef(instance.fitView);
  fitView.current = instance.fitView;
  const setCenter = useRef(instance.setCenter);
  setCenter.current = instance.setCenter;
  const getInternalNode = useRef(instance.getInternalNode);
  getInternalNode.current = instance.getInternalNode;

  useEffect(() => {
    const step = spec.steps[stepIndex];
    if (!step) return;

    const moduleId = glowModuleId ?? step.moduleId;
    const neighborIds = neighborhood(spec, moduleId).filter((id) => id !== moduleId);

    let frame = 0;
    let attempts = 0;

    const measured = (id: string) => {
      const node = getInternalNode.current(id);
      return Boolean(node?.measured.width && node.measured.height);
    };

    const boxOf = (id: string): NodeBox | null => {
      const node = getInternalNode.current(id);
      if (!node) return null;
      const width = node.measured.width ?? NODE_WIDTH;
      const height = node.measured.height ?? NODE_HEIGHT;
      return { id, x: node.internals.positionAbsolute.x, y: node.internals.positionAbsolute.y, width, height };
    };

    const focusNode = () => {
      const container = containerRef.current;
      const box = boxOf(moduleId);
      if (!container || !box) return;
      const zoom = Math.min(PHONE_MAX_ZOOM, Math.max(PHONE_MIN_ZOOM, (container.clientWidth * PHONE_NODE_FILL) / box.width));
      void setCenter.current(box.x + box.width / 2, box.y + box.height / 2, {
        zoom,
        duration: reduced ? 0 : FOCUS_DURATION_MS,
      });
    };

    const frameNeighborhood = () => {
      const container = containerRef.current;
      if (!container) return;
      if (container.clientWidth < COMPACT_WIDTH) {
        focusNode();
        return;
      }
      const boxes = new Map<string, NodeBox>();
      for (const id of [moduleId, ...neighborIds]) {
        const box = boxOf(id);
        if (box) boxes.set(id, box);
      }
      const shown = visibleNeighborhood(moduleId, neighborIds, boxes, container.getBoundingClientRect(), MIN_FOCUS_ZOOM);
      void fitView.current({
        nodes: (shown.length > 0 ? shown : [moduleId]).map((id) => ({ id })),
        padding: FOCUS_PADDING,
        minZoom: MIN_FOCUS_ZOOM,
        maxZoom: MAX_FOCUS_ZOOM,
        duration: reduced ? 0 : FOCUS_DURATION_MS,
      });
    };

    const run = () => {
      const ready = measured(moduleId) && neighborIds.every(measured);
      if (!ready && attempts < 60) {
        attempts += 1;
        frame = window.requestAnimationFrame(run);
        return;
      }

      if (!hasShownOverview.current) {
        hasShownOverview.current = true;
        void fitView.current({ padding: OVERVIEW_PADDING, minZoom: 0.05, maxZoom: 1, duration: 0 });
        window.setTimeout(frameNeighborhood, 240);
        return;
      }

      frameNeighborhood();
    };

    frame = window.requestAnimationFrame(run);
    return () => window.cancelAnimationFrame(frame);
  }, [glowModuleId, reduced, spec, stepIndex]);

  return containerRef;
}

function TourFlow({ spec, stepIndex, glowModuleId, onOpenFile }: Props) {
  const containerRef = useFocusCamera(stepIndex, spec, glowModuleId);
  const [openId, setOpenId] = useState<string | null>(null);

  const openFile = useCallback(
    (path: string) => {
      onOpenFile(path);
      setOpenId(null);
    },
    [onOpenFile],
  );

  const toggle = useCallback((moduleId: string) => {
    setOpenId((prev) => (prev === moduleId ? null : moduleId));
  }, []);

  const positions = useMemo(() => layoutModules(spec.modules, spec.moduleEdges), [spec.modules, spec.moduleEdges]);
  const nodes = useMemo(
    () => buildNodes(spec, positions, stepIndex, glowModuleId, openId, toggle, openFile),
    [spec, positions, stepIndex, glowModuleId, openId, toggle, openFile],
  );
  const edges = useMemo(() => buildEdges(spec, stepIndex), [spec, stepIndex]);

  const onNodeClick = useCallback<NodeMouseHandler<ModuleFlowNode>>((_event, node) => {
    setOpenId((prev) => (prev === node.id ? null : node.id));
  }, []);

  useEffect(() => {
    setOpenId(null);
  }, [stepIndex]);

  return (
    <div ref={containerRef} className="h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodeClick={onNodeClick}
        onPaneClick={() => setOpenId(null)}
        fitView
        fitViewOptions={{ padding: OVERVIEW_PADDING, minZoom: 0.05, maxZoom: 1 }}
        minZoom={0.05}
        maxZoom={2}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        attributionPosition="bottom-left"
        className="h-full w-full"
      >
        <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="var(--color-border)" />
      </ReactFlow>
    </div>
  );
}

export const TourMap = memo(function TourMap(props: Props) {
  return (
    <ReactFlowProvider>
      <TourFlow {...props} />
    </ReactFlowProvider>
  );
});
