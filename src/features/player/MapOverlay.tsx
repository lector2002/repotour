"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";
import type { TourSpec } from "@/contracts";
import { TourMap } from "./TourMap";
import { useReducedMotion } from "./useReducedMotion";

type Props = {
  open: boolean;
  spec: TourSpec;
  stepIndex: number;
  glowModuleId: string | null;
  onClose: () => void;
  onOpenFile: (path: string) => void;
};

export function MapOverlay({ open, spec, stepIndex, glowModuleId, onClose, onOpenFile }: Props) {
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, open]);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="map-overlay"
          role="dialog"
          aria-label="Architecture map"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.2, ease: "easeOut" }}
          className="fixed inset-0 z-50 flex flex-col bg-bg"
        >
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
            <span className="font-display text-base font-semibold tracking-[-0.02em] text-text">Architecture map</span>
            <button
              type="button"
              aria-label="Close map"
              title="Close map"
              onClick={onClose}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-text"
            >
              <svg viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" className="h-4 w-4">
                <path d="m4 4 8 8M12 4l-8 8" />
              </svg>
            </button>
          </div>
          <div data-tour-map className="relative min-h-0 flex-1">
            <TourMap
              spec={spec}
              stepIndex={stepIndex}
              glowModuleId={glowModuleId}
              variant="overlay"
              onOpenFile={(path) => {
                onOpenFile(path);
                onClose();
              }}
            />
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
