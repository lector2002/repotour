"use client";

import { DEPTHS, DEPTH_LABEL, type Depth } from "./types";
import { useReducedMotion } from "./useReducedMotion";

export function DepthControl({ depth, onChange }: { depth: Depth; onChange: (next: Depth) => void }) {
  const index = DEPTHS.indexOf(depth);
  const reduced = useReducedMotion();
  return (
    <div
      role="radiogroup"
      aria-label="Narration depth"
      className="relative grid shrink-0 grid-cols-3 rounded-lg bg-raised p-0.5 shadow-[inset_0_0_0_1px_var(--color-border)]"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0.5 left-0.5 rounded-md bg-accent/15 ring-1 ring-accent/50"
        style={{
          width: "calc((100% - 4px) / 3)",
          transform: `translateX(${index * 100}%)`,
          transition: reduced ? "none" : "transform var(--duration-panel) var(--ease-calm)",
        }}
      />
      {DEPTHS.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={option === depth}
          onClick={() => onChange(option)}
          className={`relative z-10 flex h-11 items-center justify-center rounded-md px-2.5 text-sm font-medium lg:h-8 ${
            option === depth ? "text-accent" : "text-muted hover:text-text"
          }`}
        >
          {DEPTH_LABEL[option]}
        </button>
      ))}
    </div>
  );
}
