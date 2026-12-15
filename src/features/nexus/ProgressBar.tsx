"use client";

import { motion } from "motion/react";
import type { AnalysisProgress } from "./types";

export function ProgressBar({ progress, complete = false }: { progress: AnalysisProgress | null; complete?: boolean }) {
  const total = progress?.total ?? 0;
  const done = progress?.done ?? 0;
  const ratio = complete ? 1 : total > 0 ? Math.min(1, done / total) : 0;
  const label = complete ? "Tour ready" : (progress?.message ?? "Preparing analysis…");

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="min-w-0 truncate font-mono text-muted">{label}</span>
        {complete ? null : (
          <span className="shrink-0 font-mono text-text">
            {done} / {total || "?"}
          </span>
        )}
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-border/60">
        <motion.div
          className="h-full rounded-full bg-accent"
          animate={{ width: `${Math.round(ratio * 100)}%` }}
          transition={{ duration: 0.35, ease: "easeOut" }}
        />
      </div>
    </div>
  );
}
