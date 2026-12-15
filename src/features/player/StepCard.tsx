"use client";

import { AnimatePresence, motion } from "motion/react";
import { DEPTH_LABEL, type Depth } from "./types";
import { useReducedMotion } from "./useReducedMotion";

type Props = {
  moduleName: string;
  title: string;
  narration: string;
  depth: Depth;
  stepIndex: number;
};

export function StepCard({ moduleName, title, narration, depth, stepIndex }: Props) {
  const reduced = useReducedMotion();
  return (
    <section className="flex min-w-0 shrink-0 flex-col gap-3 rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="max-w-full truncate rounded-full border border-accent/40 bg-raised px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-accent">
          {moduleName}
        </span>
        <span className="font-mono text-[10px] uppercase tracking-wide text-muted">{DEPTH_LABEL[depth]}</span>
      </div>
      <h2 className="text-lg font-semibold tracking-tight text-text sm:text-xl">{title}</h2>
      <div className="relative lg:max-h-40 lg:overflow-y-auto lg:pr-1">
        <AnimatePresence mode="wait">
          <motion.p
            key={`${stepIndex}-${depth}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.3, ease: "easeOut" }}
            className="text-sm leading-relaxed text-muted"
          >
            {narration}
          </motion.p>
        </AnimatePresence>
      </div>
    </section>
  );
}
