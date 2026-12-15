"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseInline, segmentsText, splitInlineSentences, type InlineSegment } from "@/lib/inlineMarkdown";
import { sentenceShares } from "./narration";
import { DEPTH_LABEL, type Depth } from "./types";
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
}: Props) {
  const reduced = useReducedMotion();
  const scrollRef = useRef<HTMLDivElement>(null);
  const paraRef = useRef<HTMLParagraphElement>(null);
  const [faded, setFaded] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [canExpand, setCanExpand] = useState(false);
  const progress = useBeatProgress(beatMs, startedAt, playing);

  const measure = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const more = el.scrollHeight - el.clientHeight - el.scrollTop > 2;
    setFaded(more);
  }, []);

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

  return (
    <section className="relative flex min-w-0 shrink-0 flex-col rounded-2xl border border-border bg-surface lg:max-h-[45%] lg:min-h-0">
      <div
        ref={scrollRef}
        data-narration
        onScroll={measure}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="max-w-full truncate rounded-full border border-accent/40 bg-raised px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-accent">
            {moduleName}
          </span>
          <span className="font-mono text-[10px] uppercase tracking-wide text-muted">{DEPTH_LABEL[depth]}</span>
        </div>
        <h2 className="text-lg font-semibold tracking-tight text-text sm:text-xl">{title}</h2>
        <AnimatePresence mode="wait">
          <motion.p
            ref={paraRef}
            key={`${stepIndex}-${depth}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.3, ease: "easeOut" }}
            className={`text-sm leading-relaxed text-muted ${expanded ? "" : "max-h-[8.125em] overflow-hidden lg:max-h-none"}`}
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
            className="-mt-1 self-start text-xs font-medium text-accent hover:text-accent-glow lg:hidden"
          >
            {expanded ? "Less" : "More"}
          </button>
        ) : null}
      </div>

      {faded ? (
        <div
          aria-hidden
          data-narration-fade
          className="pointer-events-none absolute inset-x-px bottom-px hidden h-7 rounded-b-2xl bg-gradient-to-t from-surface via-surface/55 to-transparent lg:block"
        />
      ) : null}
    </section>
  );
}
