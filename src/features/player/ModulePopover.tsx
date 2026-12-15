"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Module } from "@/contracts";

export type PopoverAnchor = { x: number; y: number; width: number; height: number };

type Props = {
  module: Module;
  anchor: PopoverAnchor | null;
  frame: PopoverAnchor | null;
  narrow: boolean;
  dockInset: number;
  onClose: () => void;
  onOpenFile: (path: string) => void;
};

const EDGE = 8;
const GAP = 10;
const MAX_WIDTH = 260;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(min, value), Math.max(min, max));
}

function place(anchor: PopoverAnchor, frame: PopoverAnchor, width: number, height: number) {
  const minLeft = frame.x + EDGE;
  const maxLeft = frame.x + frame.width - width - EDGE;
  const minTop = frame.y + EDGE;
  const maxTop = frame.y + frame.height - height - EDGE;

  const leftOfNode = anchor.x - width - GAP;
  if (leftOfNode >= minLeft) {
    return { left: leftOfNode, top: clamp(anchor.y, minTop, maxTop) };
  }

  const belowNode = anchor.y + anchor.height + GAP;
  if (belowNode + height <= frame.y + frame.height - EDGE) {
    return { left: clamp(anchor.x, minLeft, maxLeft), top: belowNode };
  }

  const rightOfNode = anchor.x + anchor.width + GAP;
  if (rightOfNode <= maxLeft) {
    return { left: rightOfNode, top: clamp(anchor.y, minTop, maxTop) };
  }

  return {
    left: clamp(leftOfNode, minLeft, maxLeft),
    top: clamp(anchor.y, minTop, maxTop),
  };
}

export function ModulePopover({ module, anchor, frame, narrow, dockInset, onClose, onOpenFile }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    if (narrow || !anchor || !frame) return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setPosition(place(anchor, frame, rect.width, rect.height));
  }, [anchor, frame, narrow, module.id]);

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (ref.current?.contains(target)) return;
      if (target.closest(".react-flow__node")) return;
      onClose();
    }
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [onClose]);

  if (typeof document === "undefined") return null;

  const sheet = narrow
    ? {
        left: 0,
        top: undefined,
        bottom: dockInset,
        width: "100%",
        maxWidth: "none",
        maxHeight: "70vh",
        borderRadius: "16px 16px 0 0",
      }
    : {
        left: position?.left ?? -9999,
        top: position?.top ?? -9999,
        bottom: undefined,
        width: "max-content",
        maxWidth: MAX_WIDTH,
        maxHeight: frame ? frame.height - EDGE * 2 : undefined,
        borderRadius: 12,
      };

  return createPortal(
    <div
      ref={ref}
      data-module-popover
      role="dialog"
      aria-label={module.name}
      className="fixed z-40 flex flex-col gap-2 overflow-y-auto bg-raised p-4 shadow-overlay ring-1 ring-overlay-border"
      style={sheet}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-text">{module.name}</p>
          <p className="mt-0.5 font-mono text-xs text-tertiary">
            {module.files.length} {module.files.length === 1 ? "file" : "files"}
          </p>
        </div>
        <button
          type="button"
          aria-label="Close module details"
          onClick={onClose}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-muted hover:text-text"
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-3.5 w-3.5">
            <path d="m4 4 8 8M12 4l-8 8" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <p className="text-sm leading-relaxed text-muted">{module.description}</p>
      <ul className="flex flex-col gap-0.5 border-t border-border pt-2">
        {module.files.length === 0 ? (
          <li className="text-xs text-muted">No files listed.</li>
        ) : (
          module.files.map((path) => (
            <li key={path}>
              <button
                type="button"
                onClick={() => onOpenFile(path)}
                title={path}
                className="w-full truncate rounded px-1 py-0.5 text-left font-mono text-xs text-text hover:bg-surface hover:text-accent"
              >
                {path}
              </button>
            </li>
          ))
        )}
      </ul>
    </div>,
    document.body,
  );
}
