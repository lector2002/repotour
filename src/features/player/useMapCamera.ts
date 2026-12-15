"use client";

import { useEffect, useRef } from "react";
import { useReactFlow as useFlowInstance, type Edge } from "@xyflow/react";
import type { TourSpec } from "@/contracts";
import {
  centerViewport,
  fitViewport,
  NODE_HEIGHT,
  NODE_WIDTH,
  visibleNeighborhood,
  zoomFor,
  type NodeBox,
} from "./layout";
import { neighborhood, type EdgeData } from "./mapGraph";
import type { ModuleFlowNode } from "./ModuleNode";
import { useReducedMotion } from "./useReducedMotion";

const CAMERA_DURATION_MS = 480;
const FIT_PADDING = 0.08;
const FIT_MAX_ZOOM = 1;
const NARROW_WIDTH = 640;
const NARROW_MIN_ZOOM = 0.5;
const NARROW_MAX_ZOOM = 0.75;
const NARROW_PADDING = 0.05;
const ATTRIBUTION_INSET = 40;

export function useMapCamera(
  stepIndex: number,
  spec: TourSpec,
  glowModuleId: string | null | undefined,
  fitAllModules = false,
) {
  const instance = useFlowInstance<ModuleFlowNode, Edge<EdgeData>>();
  const reduced = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const fitAll = useRef(false);

  useEffect(() => {
    const step = spec.steps[stepIndex];
    const container = containerRef.current;
    if (!step || !container) return;

    const moduleId = glowModuleId ?? step.moduleId;
    const neighborIds = neighborhood(spec, moduleId).filter((id) => id !== moduleId);
    let frame = 0;
    let attempts = 0;
    let cancelled = false;

    const boxOf = (id: string): NodeBox | null => {
      const node = instance.getInternalNode(id);
      if (!node) return null;
      return {
        id,
        x: node.internals.positionAbsolute.x,
        y: node.internals.positionAbsolute.y,
        width: node.measured.width ?? NODE_WIDTH,
        height: node.measured.height ?? NODE_HEIGHT,
      };
    };

    const run = () => {
      if (cancelled) return;
      const boxes = spec.modules.map((module) => boxOf(module.id));
      if (boxes.some((box) => !box)) {
        if (attempts < 60) {
          attempts += 1;
          frame = window.requestAnimationFrame(run);
        }
        return;
      }
      const measured = boxes as NodeBox[];
      const viewport = { width: container.clientWidth, height: container.clientHeight };
      const duration = reduced ? 0 : CAMERA_DURATION_MS;
      const frameNarrow = viewport.width < NARROW_WIDTH;

      if (fitAllModules || !frameNarrow) {
        if (!fitAll.current) {
          fitAll.current = true;
          const next = fitViewport(measured, viewport, FIT_PADDING, FIT_MAX_ZOOM, {
            right: ATTRIBUTION_INSET,
            bottom: ATTRIBUTION_INSET,
          });
          if (next) void instance.setViewport(next, { duration: 0 });
        }
        return;
      }

      const current = measured.find((box) => box.id === moduleId);
      if (!current) return;
      const boxMap = new Map(measured.map((box) => [box.id, box]));
      const shown = visibleNeighborhood(moduleId, neighborIds, boxMap, viewport, NARROW_MAX_ZOOM);
      const selected = measured.filter((box) => shown.includes(box.id));
      const zoom = Math.min(
        NARROW_MAX_ZOOM,
        Math.max(NARROW_MIN_ZOOM, zoomFor(selected.length > 0 ? selected : [current], viewport, NARROW_PADDING)),
      );
      void instance.setViewport(centerViewport(current, viewport, zoom), { duration });
    };

    frame = window.requestAnimationFrame(run);

    let resizeFrame = 0;
    const observer = new ResizeObserver(() => {
      window.cancelAnimationFrame(resizeFrame);
      resizeFrame = window.requestAnimationFrame(() => {
        fitAll.current = false;
        attempts = 0;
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
  }, [fitAllModules, glowModuleId, instance, reduced, spec, stepIndex]);

  return containerRef;
}
