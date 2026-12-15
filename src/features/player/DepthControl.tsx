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
      className="relative grid grid-cols-3 rounded-full border border-border bg-raised p-0.5"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0.5 left-0.5 rounded-full bg-accent/15 ring-1 ring-accent/50"
        style={{
          width: "calc((100% - 4px) / 3)",
          transform: `translateX(${index * 100}%)`,
          transition: reduced ? "none" : "transform 300ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      />
      {DEPTHS.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={option === depth}
          onClick={() => onChange(option)}
          className={`relative z-10 rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
            option === depth ? "text-accent" : "text-muted hover:text-text"
          }`}
        >
          {DEPTH_LABEL[option]}
        </button>
      ))}
    </div>
  );
}
