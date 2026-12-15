"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { NexusEvent } from "@/contracts";
import { parseInline } from "@/lib/inlineMarkdown";
import { askQuestion, type AskAnswer, type AskRef } from "./ask";
import type { Depth } from "./types";
import { useReducedMotion } from "./useReducedMotion";

type Exchange = AskAnswer & { id: string; question: string };

type Props = {
  owner: string;
  repo: string;
  stepId: string;
  stepIndex: number;
  depth: Depth;
  onRef: (ref: AskRef) => void;
  onEvent: (event: NexusEvent) => void;
};

const MAX_EXCHANGES = 3;
const PLACEHOLDER = "e.g. Why is this a separate module?";

export function RefChips({ refs, onRef }: { refs: AskRef[]; onRef: (ref: AskRef) => void }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5">
      {refs.map((ref) => (
        <li key={`${ref.file}:${ref.lines.join("-")}`}>
          <button
            type="button"
            data-ask-ref
            onClick={() => onRef(ref)}
            title={ref.why || ref.file}
            className="max-w-full truncate rounded-full border border-border bg-raised px-2 py-0.5 font-mono text-[10px] text-muted hover:border-accent/40 hover:text-accent"
          >
            {ref.file}:{ref.lines[0]}-{ref.lines[1]}
          </button>
        </li>
      ))}
    </ul>
  );
}

function MetaLine({ event }: { event: NexusEvent | null }) {
  if (!event) return null;
  const tokens = (event.promptTokens ?? 0) + (event.completionTokens ?? 0);
  const parts = [
    event.model ? `answered by ${event.model}` : "answered",
    tokens > 0 ? `${tokens} tok` : "",
    event.ms !== undefined ? `${Math.round(event.ms)} ms` : "",
  ].filter(Boolean);
  return <p className="mt-1.5 font-mono text-[10px] text-muted/70">{parts.join(" · ")}</p>;
}

function Shimmer() {
  return (
    <div className="flex items-center gap-2 py-1" aria-live="polite">
      <span className="h-px min-w-0 flex-1 overflow-hidden rounded-full bg-border">
        <motion.span
          className="block h-full w-1/3 rounded-full bg-accent/70"
          animate={{ x: ["-100%", "300%"] }}
          transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
        />
      </span>
      <span className="shrink-0 text-xs text-muted">Routing through Nexus...</span>
    </div>
  );
}

export function AskBox({ owner, repo, stepId, stepIndex, depth, onRef, onEvent }: Props) {
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [log, setLog] = useState<Exchange[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setLog([]);
    setQuestion("");
    setError(null);
    setBusy(false);
    abortRef.current?.abort();
    abortRef.current = null;
  }, [stepIndex]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const send = useCallback(async () => {
    const text = question.trim();
    if (text.length < 3 || busy) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setError(null);
    try {
      const answer = await askQuestion({ owner, repo, stepId, question: text, depth }, controller.signal);
      if (controller.signal.aborted) return;
      if (answer.event) onEvent(answer.event);
      setLog((prev) =>
        [{ ...answer, id: `${Date.now()}`, question: text }, ...prev].slice(0, MAX_EXCHANGES),
      );
      setQuestion("");
    } catch (caught) {
      if (controller.signal.aborted) return;
      setError(caught instanceof Error ? caught.message : "The answer could not be generated.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }, [busy, depth, onEvent, owner, question, repo, stepId]);

  const close = useCallback(() => {
    abortRef.current?.abort();
    setOpen(false);
    setBusy(false);
  }, []);

  return (
    <section
      data-ask-box
      className="shrink-0 rounded-2xl border border-border bg-surface"
      onKeyDown={(event) => {
        if (event.key === "Escape") close();
      }}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-2.5">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="flex items-center gap-1.5 text-xs font-medium text-muted hover:text-accent"
        >
          <span aria-hidden>?</span>
          Ask about this
        </button>
        {log.length > 0 && !open ? (
          <span className="font-mono text-[10px] text-muted/70">{log.length} asked</span>
        ) : null}
      </div>

      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            key="ask"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-2 border-t border-border/70 px-4 py-3">
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void send();
                }}
                className="flex min-w-0 items-center gap-2"
              >
                <input
                  ref={inputRef}
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  placeholder={PLACEHOLDER}
                  maxLength={500}
                  aria-label="Ask a question about this step"
                  className="min-w-0 flex-1 rounded-full border border-border bg-raised px-3 py-1.5 text-sm text-text placeholder:text-muted/70 focus:border-accent/50 focus:outline-none"
                />
                <button
                  type="submit"
                  data-ask-send
                  disabled={busy || question.trim().length < 3}
                  aria-label="Send question"
                  className="flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-accent/50 bg-accent px-3 text-xs font-medium text-bg disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span aria-hidden>↑</span>
                  Send
                </button>
              </form>

              {busy ? <Shimmer /> : null}
              {error ? (
                <p role="alert" className="text-xs text-muted">
                  {error}
                </p>
              ) : null}

              {log.length > 0 ? (
                <ul className="flex max-h-64 flex-col gap-3 overflow-y-auto pt-1 lg:max-h-56">
                  {log.map((entry) => (
                    <li key={entry.id} className="rounded-xl border border-border/60 bg-raised/40 px-3 py-2.5">
                      <p className="mb-1.5 text-xs text-muted">“{entry.question}”</p>
                      <p data-ask-answer className="text-sm leading-relaxed text-text">
                        {parseInline(entry.answer).map((segment, index) => {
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
                      </p>
                      <RefChips refs={entry.refs} onRef={onRef} />
                      <MetaLine event={entry.event} />
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  );
}
