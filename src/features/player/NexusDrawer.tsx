"use client";

import { AnimatePresence, motion } from "motion/react";
import type { NexusEvent } from "@/contracts";
import { NexusPanel } from "@/features/nexus/NexusPanel";

type Props = {
  open: boolean;
  events: NexusEvent[];
  onClose: () => void;
};

export function NexusDrawer({ open, events, onClose }: Props) {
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
            role="dialog"
            aria-label="Nexus run"
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex h-full w-full max-w-md flex-col gap-3 overflow-y-auto border-l border-border bg-bg p-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium text-text">Nexus run</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="rounded-full border border-border bg-raised px-2.5 py-0.5 text-xs text-muted hover:text-text"
              >
                Close
              </button>
            </div>
            <NexusPanel events={events} running={false} error={null} />
          </motion.aside>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
