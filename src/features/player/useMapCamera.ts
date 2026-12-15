"use client";

import { useEffect, useRef, useState } from "react";
import { useReactFlow as useFlowInstance, type Edge } from "@xyflow/react";
import type { TourSpec } from "@/contracts";
import {
  fitNeighborhood,
  fitViewport,
  NARROW_MAX_ZOOM,
  NARROW_MIN_ZOOM,
  NODE_HEIGHT,
  NODE_WIDTH,
  stripArea,
  type NodeBox,
} from "./layout";
import { neighborhood, type EdgeData } from "./mapGraph";
import type { ModuleFlowNode } from "./ModuleNode";
import { useReducedMotion } from "./useReducedMotion";

const CAMERA_DURATION_MS = 480;
const FIT_PADDING = 0.08;
const FIT_MAX_ZOOM = 1;
const NARROW_WIDTH = 640;

export function useMapCamera(
  stepIndex: number,
  spec: TourSpec,
  glowModuleId: string | null | undefined,
  positions: Map<string, { x: number; y: number }>,
  fitAllModules = false,
) {
  const instance = useFlowInstance<ModuleFlowNode, Edge<EdgeData>>();
  const reduced = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const fitAll = useRef(false);
  const [visibleIds, setVisibleIds] = useState<string[] | null>(null);

  useEffect(() => {
    const step = spec.steps[stepIndex];
    const container = containerRef.current;
    if (!step || !container) return;

    const moduleId = glowModuleId ?? step.moduleId;
    const neighborIds = neighborhood(spec, moduleId).filter((id) => id !== moduleId);
    const boxes = new Map<string, NodeBox>();
    for (const module of spec.modules) {
      const position = positions.get(module.id) ?? { x: 0, y: 0 };
      boxes.set(module.id, {
        id: module.id,
        x: position.x,
        y: position.y,
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
      });
    }
    const all = [...boxes.values()];
    let frame = 0;
    let cancelled = false;

    const run = () => {
      if (cancelled) return;
      const viewport = { width: container.clientWidth, height: container.clientHeight };
      if (viewport.width <= 0 || viewport.height <= 0) return;
      const duration = reduced ? 0 : CAMERA_DURATION_MS;
      const frameNarrow = viewport.width < NARROW_WIDTH;

      if (fitAllModules || !frameNarrow) {
        setVisibleIds(null);
        if (!fitAll.current) {
          fitAll.current = true;
          const next = fitViewport(all, viewport, FIT_PADDING, FIT_MAX_ZOOM);
          if (next) void instance.setViewport(next, { duration: 0 });
        }
        return;
      }

      const area = stripArea(viewport.width, viewport.height);
      const fitted = fitNeighborhood(moduleId, neighborIds, boxes, area, NARROW_MIN_ZOOM, NARROW_MAX_ZOOM);
      setVisibleIds(fitted.ids.length > 0 ? fitted.ids : [moduleId]);
      if (fitted.transform) void instance.setViewport(fitted.transform, { duration });
    };

    frame = window.requestAnimationFrame(run);

    let resizeFrame = 0;
    const observer = new ResizeObserver(() => {
      window.cancelAnimationFrame(resizeFrame);
      resizeFrame = window.requestAnimationFrame(() => {
        fitAll.current = false;
        window.cancelAnimationFrame(frame);
        frame = window.requestAnimationFrame(run);
      });
    });
    observer.observe(container);

    return () => {
      cancelled = true;
      observer.disconnect();
      window.cancelAnimationFrame(frame);
      window.cancelAnimationFrame(resizeFrame);
    };
  }, [fitAllModules, glowModuleId, instance, positions, reduced, spec, stepIndex]);

  return { containerRef, visibleIds };
}
