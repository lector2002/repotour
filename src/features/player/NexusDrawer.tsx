"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef } from "react";
import type { NexusEvent } from "@/contracts";
import { NexusPanel } from "@/features/nexus/NexusPanel";

type Props = {
  open: boolean;
  events: NexusEvent[];
  onClose: () => void;
};

export function NexusDrawer({ open, events, onClose }: Props) {
  const drawerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    drawerRef.current?.focus();
    return () => opener?.focus();
  }, [open]);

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
          key="drawer"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="fixed inset-0 z-50 flex justify-end"
        >
          <button
            type="button"
            aria-label="Close Nexus panel"
            onClick={onClose}
            className="absolute inset-0 bg-bg/70 backdrop-blur-sm"
          />
          <motion.aside
            ref={drawerRef}
            role="dialog"
            aria-label="Nexus run"
            tabIndex={-1}
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex h-full w-full max-w-md flex-col gap-3 overflow-y-auto rounded-l-2xl bg-raised p-4 shadow-overlay ring-1 ring-overlay-border"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-text">Nexus run</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                title="Close"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-text"
              >
                <svg viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" className="h-4 w-4">
                  <path d="m4 4 8 8M12 4l-8 8" />
                </svg>
              </button>
            </div>
            <NexusPanel events={events} running={false} error={null} />
          </motion.aside>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
