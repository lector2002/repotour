"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { layoutModules, NODE_HEIGHT, NODE_WIDTH } from "./layout";
import { ModuleNode, type ModuleFlowNode } from "./ModuleNode";
import { useReducedMotion } from "./useReducedMotion";

const nodeTypes = { module: ModuleNode };

const MIN_FOCUS_ZOOM = 0.95;
const MAX_FOCUS_ZOOM = 1.2;
const FOCUS_DURATION_MS = 900;
const OVERVIEW_PADDING = "8%";
const FOCUS_PADDING = "16%";

type Props = {
  spec: TourSpec;
  stepIndex: number;
  onOpenFile: (path: string) => void;
};

type EdgeData = { kind: "import" | "flow"; active: boolean };

function buildNodes(
  spec: TourSpec,
  positions: Map<string, { x: number; y: number }>,
  stepIndex: number,
  openId: string | null,
  onOpenFile: (path: string) => void,
) {
  const step = spec.steps[stepIndex];
  const currentModule = step?.moduleId;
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

function useFocusCamera(stepIndex: number, spec: TourSpec) {
  const instance = useFlowInstance<ModuleFlowNode, Edge<EdgeData>>();
  const reduced = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const hasShownOverview = useRef(false);
  const fitView = useRef(instance.fitView);
  fitView.current = instance.fitView;
  const getInternalNode = useRef(instance.getInternalNode);
  getInternalNode.current = instance.getInternalNode;

  useEffect(() => {
    const step = spec.steps[stepIndex];
    if (!step) return;

    const moduleId = step.moduleId;
    const edgeFrom = step.edge?.from;
    const pairs = edgeFrom && edgeFrom !== moduleId ? [moduleId, edgeFrom] : [moduleId];

    let frame = 0;
    let attempts = 0;

    const measured = (id: string) => {
      const node = getInternalNode.current(id);
      return Boolean(node?.measured.width && node.measured.height);
    };

    const roomForPair = () => {
      const container = containerRef.current;
      if (!container || pairs.length < 2) return false;
      const first = getInternalNode.current(pairs[0] ?? "");
      const second = getInternalNode.current(pairs[1] ?? "");
      if (!first || !second) return false;
      const left = Math.min(first.internals.positionAbsolute.x, second.internals.positionAbsolute.x);
      const right = Math.max(
        first.internals.positionAbsolute.x + (first.measured.width ?? 0),
        second.internals.positionAbsolute.x + (second.measured.width ?? 0),
      );
      const usable = container.clientWidth * 0.68;
      return usable / Math.max(1, right - left) >= MIN_FOCUS_ZOOM;
    };

    const run = () => {
      const ready = measured(moduleId) && pairs.every(measured);
      if (!ready && attempts < 60) {
        attempts += 1;
        frame = window.requestAnimationFrame(run);
        return;
      }

      const ids = (roomForPair() ? pairs : [moduleId]).map((id) => ({ id }));

      if (!hasShownOverview.current) {
        hasShownOverview.current = true;
        void fitView.current({ padding: OVERVIEW_PADDING, minZoom: 0.05, maxZoom: 1, duration: 0 });
        window.setTimeout(() => {
          void fitView.current({
            nodes: ids,
            padding: FOCUS_PADDING,
            minZoom: MIN_FOCUS_ZOOM,
            maxZoom: MAX_FOCUS_ZOOM,
            duration: reduced ? 0 : FOCUS_DURATION_MS,
          });
        }, 240);
        return;
      }

      void fitView.current({
        nodes: ids,
        padding: FOCUS_PADDING,
        minZoom: MIN_FOCUS_ZOOM,
        maxZoom: MAX_FOCUS_ZOOM,
        duration: reduced ? 0 : FOCUS_DURATION_MS,
      });
    };

    frame = window.requestAnimationFrame(run);
    return () => window.cancelAnimationFrame(frame);
  }, [reduced, spec, stepIndex]);

  return containerRef;
}

function TourFlow({ spec, stepIndex, onOpenFile }: Props) {
  const containerRef = useFocusCamera(stepIndex, spec);
  const [openId, setOpenId] = useState<string | null>(null);

  const openFile = useCallback(
    (path: string) => {
      onOpenFile(path);
      setOpenId(null);
    },
    [onOpenFile],
  );

  const positions = useMemo(() => layoutModules(spec.modules, spec.moduleEdges), [spec.modules, spec.moduleEdges]);
  const nodes = useMemo(
    () => buildNodes(spec, positions, stepIndex, openId, openFile),
    [spec, positions, stepIndex, openId, openFile],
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

export function TourMap(props: Props) {
  return (
    <ReactFlowProvider>
      <TourFlow {...props} />
    </ReactFlowProvider>
  );
}
