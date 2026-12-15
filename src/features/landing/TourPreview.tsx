"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "@/features/player/useReducedMotion";
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  NODE_HEIGHT,
  NODE_WIDTH,
  PREVIEW_EDGES,
  PREVIEW_MODULES,
  PREVIEW_STEPS,
  type PreviewStep,
} from "./previewFixture";

const STEP_MS = 3200;

function edgePath(id: string): string {
  return PREVIEW_EDGES.find((edge) => edge.id === id)?.path ?? "";
}

function pct(value: number, total: number): string {
  return `${(value / total) * 100}%`;
}

function CodeLine({ text, number, lit }: { text: string; number: number; lit: boolean }) {
  return (
    <div
      className={`flex gap-1.5 border-l-2 pl-1.5 sm:gap-2 ${
        lit ? "border-accent bg-accent/10 text-text" : "border-transparent text-muted/80"
      }`}
    >
      <span className={`w-5 shrink-0 text-right sm:w-7 ${lit ? "text-accent/80" : "text-muted/40"}`}>
        {number}
      </span>
      <span className="whitespace-pre">{text || " "}</span>
    </div>
  );
}

function MiniMap({ step, reduced }: { step: PreviewStep; reduced: boolean }) {
  const current = PREVIEW_MODULES.find((module) => module.id === step.moduleId);
  const path = edgePath(step.edgeId);

  return (
    <div
      className="relative w-full"
      style={{ aspectRatio: `${MAP_WIDTH} / ${MAP_HEIGHT}` }}
    >
      <svg
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        className="absolute inset-0 h-full w-full"
        role="presentation"
      >
        {PREVIEW_EDGES.map((edge) => (
          <path
            key={edge.id}
            d={edge.path}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            className="text-border"
          />
        ))}
        <path d={path} fill="none" stroke="currentColor" strokeWidth="1.6" className="text-accent/50" />
        {!reduced && path ? (
          <circle key={step.id} r="3.4" fill="currentColor" className="text-accent">
            <animateMotion dur="1.4s" fill="freeze" path={path} />
          </circle>
        ) : null}
      </svg>

      {PREVIEW_MODULES.map((module) => {
        const active = module.id === current?.id;
        return (
          <div
            key={module.id}
            className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-md border px-0.5 font-mono text-[10px] leading-none sm:text-[11px] ${
              active
                ? "border-accent bg-accent/15 text-accent shadow-[0_0_14px_rgba(94,234,212,0.35)]"
                : "border-muted/30 bg-muted/5 text-muted/80"
            }`}
            style={{
              left: pct(module.x, MAP_WIDTH),
              top: pct(module.y, MAP_HEIGHT),
              width: pct(NODE_WIDTH, MAP_WIDTH),
              height: pct(NODE_HEIGHT, MAP_HEIGHT),
            }}
          >
            <span className="truncate">{module.name}</span>
          </div>
        );
      })}
    </div>
  );
}

export function TourPreview() {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState(0);
  const step = PREVIEW_STEPS[reduced ? 0 : index] ?? PREVIEW_STEPS[0]!;

  useEffect(() => {
    if (reduced) {
      setIndex(0);
      return;
    }
    const timer = setInterval(() => {
      setIndex((value) => (value + 1) % PREVIEW_STEPS.length);
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [reduced]);

  useEffect(() => {
    setTyped(0);
    if (reduced) {
      setTyped(step.caption.length);
      return;
    }
    const timer = setInterval(() => {
      setTyped((count) => {
        if (count >= step.caption.length) {
          clearInterval(timer);
          return count;
        }
        return count + 1;
      });
    }, 18);
    return () => clearInterval(timer);
  }, [reduced, step]);

  const highlightFrom = step.highlight[0] - step.startLine;
  const highlightTo = step.highlight[1] - step.startLine;
  const shown = reduced ? step.caption : step.caption.slice(0, typed);

  return (
    <div
      aria-hidden
      className="w-full rounded-2xl border border-border/80 bg-surface/80 p-3 shadow-[0_30px_80px_-24px_rgba(0,0,0,0.85),0_0_70px_-16px_rgba(94,234,212,0.28)] backdrop-blur sm:p-4"
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span aria-hidden className="flex gap-1">
            <span className="size-1.5 rounded-full bg-border" />
            <span className="size-1.5 rounded-full bg-border" />
            <span className="size-1.5 rounded-full bg-accent/70" />
          </span>
          <span className="truncate text-xs font-medium text-text/90 sm:text-sm">
            RepoTour explains RepoTour
          </span>
        </div>
        <span className="shrink-0 font-mono text-[11px] text-muted/70">
          {String(index + 1).padStart(2, "0")} / {String(PREVIEW_STEPS.length).padStart(2, "0")}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex items-center justify-center rounded-lg border border-border/70 bg-bg/40 p-2">
          <div className="w-full max-w-[250px] xl:max-w-none">
            <MiniMap step={step} reduced={reduced} />
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-border/70 bg-bg/60 p-2">
          <div className="mb-2 flex items-center justify-between gap-2 border-b border-border/60 pb-1.5">
            <span className="truncate font-mono text-[10px] text-muted/80">{step.file}</span>
            <span className="shrink-0 font-mono text-[10px] text-accent/80">{step.title}</span>
          </div>
          <div className="overflow-hidden font-mono text-[10px] leading-[1.55] sm:text-xs sm:leading-[1.6]">
            {step.lines.map((text, lineIndex) => (
              <CodeLine
                key={lineIndex}
                text={text}
                number={step.startLine + lineIndex}
                lit={lineIndex >= highlightFrom && lineIndex <= highlightTo}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="mt-3 min-h-10 border-t border-border/60 pt-2">
        <p className="text-xs leading-snug text-muted sm:text-sm">
          <span className="text-text/85">{shown}</span>
          {!reduced && typed < step.caption.length ? (
            <span className="ml-px inline-block h-3 w-1 translate-y-px bg-accent/80" />
          ) : null}
        </p>
      </div>

      <div className="mt-2 flex gap-1">
        {PREVIEW_STEPS.map((entry, entryIndex) => (
          <div key={entry.id} className="h-1 flex-1 overflow-hidden rounded-full bg-border/80">
            {entryIndex < index ? (
              <div className="h-full w-full bg-accent/70" />
            ) : entryIndex === index && !reduced ? (
              <div key={step.id} className="preview-fill h-full w-full origin-left bg-accent" />
            ) : entryIndex === index ? (
              <div className="h-full w-full bg-accent/70" />
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
