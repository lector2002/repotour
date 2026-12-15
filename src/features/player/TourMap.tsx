"use client";

import { memo, useCallback, useEffect, useMemo, useState } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  type NodeMouseHandler,
} from "@xyflow/react";
import type { TourSpec } from "@/contracts";
import { layoutModules } from "./layout";
import { buildEdges, buildNodes } from "./mapGraph";
import { ModuleNode, type ModuleFlowNode } from "./ModuleNode";
import { ModulePopover, type PopoverAnchor } from "./ModulePopover";
import { useMapCamera } from "./useMapCamera";
import { useReducedMotion } from "./useReducedMotion";

const nodeTypes = { module: ModuleNode };

const FIT_PADDING = 0.08;
const FIT_MAX_ZOOM = 1;
const NARROW_WIDTH = 640;

type Props = {
  spec: TourSpec;
  stepIndex: number;
  glowModuleId?: string | null;
  dockInset?: number;
  variant?: "player" | "overlay";
  onOpenFile: (path: string) => void;
};

function useViewportWidth(): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const measure = () => setWidth(window.innerWidth);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  return width;
}

function TourFlow({ spec, stepIndex, glowModuleId, dockInset = 0, variant = "player", onOpenFile }: Props) {
  const viewportWidth = useViewportWidth();
  const overlay = variant === "overlay";
  const narrow = !overlay && viewportWidth > 0 && viewportWidth < NARROW_WIDTH;
  const positions = useMemo(() => layoutModules(spec.modules, spec.moduleEdges), [spec.modules, spec.moduleEdges]);
  const { containerRef, visibleIds } = useMapCamera(stepIndex, spec, glowModuleId, positions, overlay);
  const reduced = useReducedMotion();
  const [openId, setOpenId] = useState<string | null>(null);
  const [anchor, setAnchor] = useState<PopoverAnchor | null>(null);
  const [frame, setFrame] = useState<PopoverAnchor | null>(null);

  const openModule = spec.modules.find((module) => module.id === openId) ?? null;

  const open = useCallback(
    (moduleId: string) => {
      const node = containerRef.current?.querySelector<HTMLElement>(`.react-flow__node[data-id="${moduleId}"]`);
      const rect = node?.getBoundingClientRect();
      const frame = containerRef.current?.getBoundingClientRect();
      setAnchor(rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null);
      setFrame(frame ? { x: frame.x, y: frame.y, width: frame.width, height: frame.height } : null);
      setOpenId(moduleId);
    },
    [containerRef],
  );

  const close = useCallback(() => setOpenId(null), []);

  const toggle = useCallback(
    (moduleId: string) => {
      if (openId === moduleId) close();
      else open(moduleId);
    },
    [close, open, openId],
  );

  const pickFile = useCallback(
    (path: string) => {
      onOpenFile(path);
      close();
    },
    [close, onOpenFile],
  );

  const nodes = useMemo(
    () => buildNodes(spec, positions, stepIndex, glowModuleId, openId, toggle, visibleIds),
    [spec, positions, stepIndex, glowModuleId, openId, toggle, visibleIds],
  );
  const edges = useMemo(
    () => buildEdges(spec, stepIndex, reduced, visibleIds),
    [spec, stepIndex, reduced, visibleIds],
  );

  const onNodeClick = useCallback<NodeMouseHandler<ModuleFlowNode>>(
    (_event, node) => {
      open(node.id);
    },
    [open],
  );

  useEffect(() => {
    setOpenId(null);
  }, [stepIndex]);

  useEffect(() => {
    if (!openId) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close, openId]);

  return (
    <div ref={containerRef} data-tour-map-surface className="dot-grid h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodeClick={onNodeClick}
        onPaneClick={close}
        fitView
        fitViewOptions={{ padding: FIT_PADDING, minZoom: 0.05, maxZoom: FIT_MAX_ZOOM }}
        minZoom={0.05}
        maxZoom={2}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        attributionPosition="bottom-right"
        className="h-full w-full"
      >
        {openModule && (narrow || (anchor && frame)) ? (
          <ModulePopover
            module={openModule}
            anchor={anchor}
            frame={frame}
            narrow={narrow}
            dockInset={dockInset}
            onClose={close}
            onOpenFile={pickFile}
          />
        ) : null}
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
