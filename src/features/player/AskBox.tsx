"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { NexusEvent } from "@/contracts";
import { providerLabel } from "@/features/nexus/provider";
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
            className="max-w-full truncate rounded-full bg-surface px-2 py-0.5 font-mono text-xs text-muted hover:text-accent"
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
    event.model ? `answered by ${event.model}${event.provider ? `, ${providerLabel(event)}` : ""}` : "answered",
    tokens > 0 ? `${tokens} tok` : "",
    event.ms !== undefined ? `${Math.round(event.ms)} ms` : "",
  ].filter(Boolean);
  return <p className="mt-1.5 font-mono text-xs text-tertiary">{parts.join(" · ")}</p>;
}

function Shimmer() {
  return (
    <div className="flex items-center gap-2 py-1" aria-live="polite">
      <span className="h-px min-w-0 flex-1 overflow-hidden rounded-lg bg-border">
        <motion.span
          className="block h-full w-1/3 rounded-lg bg-accent/70"
          animate={{ x: ["-100%", "300%"] }}
          transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
        />
      </span>
      <span className="shrink-0 text-xs text-muted">Routing through Nexus...</span>
    </div>
  );
}

function ArrowIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" />
    </svg>
  );
}

function MessageIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2.5 3.5h11v7h-6l-3.2 2.6v-2.6H2.5z" />
    </svg>
  );
}

export function AskBox({ owner, repo, stepId, stepIndex, depth, onRef, onEvent }: Props) {
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [log, setLog] = useState<Exchange[]>([]);
  const [listFaded, setListFaded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const measureList = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    setListFaded(el.scrollHeight - el.clientHeight - el.scrollTop > 2);
  }, []);

  useLayoutEffect(() => {
    const el = listRef.current;
    if (!open || !el) return;
    measureList();
    const observer = new ResizeObserver(measureList);
    observer.observe(el);
    for (const child of Array.from(el.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [log, measureList, open, busy, error]);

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
      setLog((prev) => [{ ...answer, id: `${Date.now()}`, question: text }, ...prev].slice(0, MAX_EXCHANGES));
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

  const pickRef = useCallback(
    (ref: AskRef) => {
      onRef(ref);
      setOpen(false);
    },
    [onRef],
  );

  return (
    <div data-ask-box className="w-full shrink-0">
      <section className={`panel shrink-0 overflow-hidden rounded-xl ${open ? "max-lg:hidden" : ""}`}>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls="ask-sheet"
          className="flex h-11 w-full items-center gap-2 px-3 text-left text-sm font-medium text-muted hover:text-accent lg:px-4"
        >
          <MessageIcon />
          <span className="flex-1">Ask about this step</span>
          {log.length > 0 && !open ? <span className="font-mono text-xs text-tertiary">{log.length} asked</span> : null}
        </button>
      </section>

      <AnimatePresence>
        {open ? (
          <motion.div
            key="ask-sheet"
            initial={{ opacity: 0, y: reduced ? 0 : 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduced ? 0 : 12 }}
            transition={{ duration: reduced ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-x-3 bottom-[var(--tour-pad)] z-40 flex max-h-[70svh] min-h-[260px] flex-col lg:absolute lg:inset-x-0 lg:bottom-0 lg:top-[calc(42%+68px)] lg:z-20 lg:max-h-none lg:min-h-0"
            onKeyDown={(event) => {
              if (event.key === "Escape") close();
            }}
          >
            <section
              id="ask-sheet"
              role="dialog"
              aria-label="Ask about this step"
              className="flex h-full min-h-0 flex-col gap-2 rounded-xl bg-raised p-4 shadow-overlay ring-1 ring-overlay-border"
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-base font-semibold text-text">Ask about this step</h3>
                <button
                  type="button"
                  aria-label="Close ask"
                  onClick={close}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:text-text"
                >
                  <svg viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" className="h-3.5 w-3.5">
                    <path d="m4 4 8 8M12 4l-8 8" strokeLinecap="round" />
                  </svg>
                </button>
              </div>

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
                  className="min-w-0 flex-1 rounded-lg bg-surface px-3 py-2 text-sm text-text placeholder:text-muted focus:outline-none"
                />
                <button
                  type="submit"
                  data-ask-send
                  disabled={busy || question.trim().length < 3}
                  aria-label="Send question"
                  title="Send question"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-bg disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowIcon />
                </button>
              </form>

              {busy ? <Shimmer /> : null}
              {error ? (
                <p role="alert" className="text-xs text-muted">
                  {error}
                </p>
              ) : null}

              <ul
                ref={listRef}
                onScroll={measureList}
                data-ask-list
                data-ask-fade={listFaded ? "true" : "false"}
                className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pt-1"
                style={
                  listFaded
                    ? {
                        maskImage: "linear-gradient(#000 calc(100% - 24px), transparent)",
                        WebkitMaskImage: "linear-gradient(#000 calc(100% - 24px), transparent)",
                      }
                    : undefined
                }
              >
                {log.map((entry) => (
                  <li key={entry.id} className="rounded-lg bg-surface px-3 py-2.5">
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
                    <RefChips refs={entry.refs} onRef={pickRef} />
                    <MetaLine event={entry.event} />
                  </li>
                ))}
              </ul>
            </section>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
