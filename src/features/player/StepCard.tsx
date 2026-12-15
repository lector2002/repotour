"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseInline, segmentsText, splitInlineSentences, type InlineSegment } from "@/lib/inlineMarkdown";
import { DepthControl } from "./DepthControl";
import { sentenceShares } from "./narration";
import type { Depth } from "./types";
import { useBeatProgress } from "./useBeatProgress";
import { useReducedMotion } from "./useReducedMotion";

function SegmentRun({ segments }: { segments: InlineSegment[] }) {
  return (
    <>
      {segments.map((segment, index) => {
        if (segment.kind === "code") {
          return (
            <code key={index} className="rounded bg-raised px-1 font-mono text-[0.92em]">
              {segment.value}
            </code>
          );
        }
        if (segment.kind === "strong") {
          return (
            <strong key={index} className="font-semibold">
              {segment.value}
            </strong>
          );
        }
        return <span key={index}>{segment.value}</span>;
      })}
    </>
  );
}

function Segments({ text }: { text: string }) {
  const segments = useMemo(() => parseInline(text), [text]);
  return <SegmentRun segments={segments} />;
}

type Props = {
  moduleName: string;
  title: string;
  narration: string;
  depth: Depth;
  stepIndex: number;
  playing: boolean;
  beatMs: number | null;
  startedAt: number | null;
  onDepth: (depth: Depth) => void;
  className?: string;
};

export function StepCard({
  moduleName,
  title,
  narration,
  depth,
  stepIndex,
  playing,
  beatMs,
  startedAt,
  onDepth,
  className = "",
}: Props) {
  const reduced = useReducedMotion();
  const scrollRef = useRef<HTMLDivElement>(null);
  const paraRef = useRef<HTMLParagraphElement>(null);
  const [faded, setFaded] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [canExpand, setCanExpand] = useState(false);
  const progress = useBeatProgress(beatMs, startedAt, playing);

  const measure = useFadeMeasure(scrollRef, setFaded);
  const measureClamp = useCallback(() => {
    const el = paraRef.current;
    if (!el) return;
    setCanExpand(el.scrollHeight - el.clientHeight > 2);
  }, []);

  useEffect(() => {
    setExpanded(false);
  }, [stepIndex, depth, narration]);

  useEffect(() => {
    const el = paraRef.current;
    if (!el) return;
    if (expanded) return;
    measureClamp();
    const observer = new ResizeObserver(measureClamp);
    observer.observe(el);
    return () => observer.disconnect();
  }, [expanded, measureClamp, narration, stepIndex, depth]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = 0;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    for (const child of Array.from(el.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [measure, stepIndex, depth, narration]);

  const reveal = playing && !reduced;
  const sentenceSegments = reveal ? splitInlineSentences(narration) : [];
  const sentences = reveal ? sentenceSegments.map(segmentsText) : [];
  const shares = reveal ? sentenceShares(sentences) : [];
  let boundary = 0;
  const activeIndex = reveal
    ? shares.findIndex((share) => {
        boundary += share;
        return progress < boundary;
      })
    : -1;
  const spoken = activeIndex === -1 ? sentences.length : activeIndex;
  const numeral = String(stepIndex + 1).padStart(2, "0");
  const showFade = faded || (canExpand && !expanded);

  return (
    <section className={`panel relative flex min-w-0 shrink-0 flex-col rounded-xl lg:h-full lg:min-h-0 ${className}`}>
      <header className="flex shrink-0 flex-col gap-2 border-b border-border px-4 py-2.5 sm:px-5 lg:gap-3 min-[1500px]:flex-row min-[1500px]:items-center">
        <div className="flex min-w-0 flex-1 items-baseline gap-3">
          <span aria-hidden className="font-mono text-[28px] leading-none text-tertiary">
            {numeral}
          </span>
          <div className="flex min-w-0 flex-col items-start gap-1">
            <h2 className="font-display text-xl font-semibold leading-tight text-text line-clamp-2">
              {title}
            </h2>
            <span className="max-w-full truncate rounded-full bg-raised px-2 py-0.5 text-xs text-muted">{moduleName}</span>
          </div>
        </div>
        <div className="w-full lg:w-fit">
          <DepthControl depth={depth} onChange={onDepth} />
        </div>
      </header>

      <div
        ref={scrollRef}
        data-narration
        data-narration-fade={showFade ? "true" : "false"}
        onScroll={measure}
        className="relative flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-4 sm:p-5"
        style={
          showFade
            ? {
                maskImage: "linear-gradient(#000 calc(100% - 24px), transparent)",
                WebkitMaskImage: "linear-gradient(#000 calc(100% - 24px), transparent)",
              }
            : undefined
        }
      >
        <AnimatePresence mode="wait">
          <motion.p
            ref={paraRef}
            key={`${stepIndex}-${depth}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.16, ease: [0.22, 1, 0.36, 1] }}
            className={`shrink-0 text-base leading-relaxed text-muted ${expanded ? "" : "max-h-[8.125em] overflow-hidden lg:max-h-none"}`}
          >
            {reveal
              ? sentenceSegments.map((segments, index) => (
                  <span
                    key={index}
                    className={index === spoken ? "text-text" : undefined}
                    style={index > spoken ? { opacity: 0.35 } : undefined}
                  >
                    <SegmentRun segments={segments} />
                  </span>
                ))
              : <Segments text={narration} />}
          </motion.p>
        </AnimatePresence>
        {canExpand || expanded ? (
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            aria-expanded={expanded}
            className="-mx-1 flex min-h-11 items-center self-start px-1 text-sm font-medium text-accent hover:text-accent-glow lg:hidden"
          >
            {expanded ? "Less" : "More"}
          </button>
        ) : null}
      </div>
    </section>
  );
}

function useFadeMeasure(ref: React.RefObject<HTMLDivElement | null>, setFaded: (value: boolean) => void) {
  return useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setFaded(el.scrollHeight - el.clientHeight - el.scrollTop > 2);
  }, [ref, setFaded]);
}
