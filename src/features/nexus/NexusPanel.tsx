"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import type { NexusEvent } from "@/contracts";
import { computeTotals, elapsedMs, formatDuration, formatTokens, modelCounts } from "./totals";
import { dedupeEvents } from "./events";

const STAGE_CHIP: Record<NexusEvent["stage"], string> = {
  ingest: "ingest",
  file: "file",
  architecture: "arch",
  flows: "flows",
  tour: "tour",
  depth: "depth",
  ask: "ask",
};

function StatusIcon({ status }: { status: NexusEvent["status"] }) {
  if (status === "done") return <span className="text-accent">✓</span>;
  if (status === "running") return <span className="animate-pulse text-muted">◐</span>;
  if (status === "retry") return <span className="text-muted">↻</span>;
  return <span className="text-text">✕</span>;
}

function EventMeta({ event }: { event: NexusEvent }) {
  return (
    <span className="flex shrink-0 items-center gap-2 pl-16 sm:pl-0">
      <span className="w-36 shrink-0 truncate font-mono text-[10px] text-muted" title={event.model}>
        {event.model ?? ""}
      </span>
      <span className="w-10 shrink-0 text-right font-mono text-[10px] text-muted">
        {event.completionTokens ? `${formatTokens(event.completionTokens)}t` : ""}
      </span>
      <span className="w-14 shrink-0 text-right font-mono text-[10px] text-muted">
        {event.ms !== undefined ? formatDuration(event.ms) : ""}
      </span>
    </span>
  );
}

function EventRow({ event }: { event: NexusEvent }) {
  return (
    <motion.li
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      data-nexus-event={event.stage}
      data-status={event.status}
      data-cached={event.cached ? "true" : undefined}
      className="flex flex-col gap-1 rounded-lg border border-border/60 bg-raised/40 px-2.5 py-1.5 text-xs sm:flex-row sm:items-center sm:gap-2"
    >
      <span className="flex min-w-0 items-center gap-2 sm:flex-1">
        <span className="w-14 shrink-0 rounded border border-border bg-surface px-1.5 py-0.5 text-center font-mono text-[10px] uppercase tracking-wide text-muted">
          {STAGE_CHIP[event.stage] ?? event.stage}
        </span>
        <span className="min-w-0 flex-1 truncate font-mono text-text" title={event.label}>
          {event.label}
        </span>
        {event.cached ? (
          <span className="shrink-0 rounded border border-accent/40 bg-surface px-1 py-0.5 font-mono text-[9px] uppercase tracking-wide text-accent">
            cached
          </span>
        ) : null}
        <span className="w-4 shrink-0 text-right sm:hidden">
          <StatusIcon status={event.status} />
        </span>
      </span>
      <EventMeta event={event} />
      <span className="hidden w-4 shrink-0 text-right sm:block">
        <StatusIcon status={event.status} />
      </span>
    </motion.li>
  );
}

function TotalsRow({ events, running }: { events: NexusEvent[]; running: boolean }) {
  const totals = computeTotals(events);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [running]);

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {[
        { label: "calls", value: String(totals.calls) },
        { label: "tokens in", value: formatTokens(totals.promptTokens) },
        { label: "tokens out", value: formatTokens(totals.completionTokens) },
        { label: "wall time", value: formatDuration(elapsedMs(totals, now)) },
      ].map((cell) => (
        <div key={cell.label} className="rounded-lg border border-border/60 bg-surface px-3 py-2">
          <div className="font-mono text-sm text-text">{cell.value}</div>
          <div className="text-[10px] uppercase tracking-wide text-muted">{cell.label}</div>
        </div>
      ))}
    </div>
  );
}

function RoutedToList({ events }: { events: NexusEvent[] }) {
  const counts = modelCounts(events);
  const max = counts[0]?.calls ?? 1;
  if (counts.length === 0) {
    return <p className="text-xs text-muted">No routed calls yet.</p>;
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {counts.map((entry) => (
        <li
          key={entry.model}
          data-model={entry.model}
          data-calls={entry.calls}
          className="flex items-center gap-2 text-xs"
        >
          <span className="w-44 shrink-0 truncate font-mono text-text" title={entry.model}>
            {entry.model}
          </span>
          <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-border/60">
            <motion.span
              className="block h-full rounded-full bg-accent"
              initial={{ width: 0 }}
              animate={{ width: `${Math.max(8, (entry.calls / max) * 100)}%` }}
              transition={{ duration: 0.3, ease: "easeOut" }}
            />
          </span>
          <span className="w-8 shrink-0 text-right font-mono text-muted">{entry.calls}</span>
        </li>
      ))}
    </ul>
  );
}

export function NexusPanel({ events, running, error }: { events: NexusEvent[]; running: boolean; error: string | null }) {
  const rows = dedupeEvents(events);
  const totals = computeTotals(rows);
  return (
    <section
      data-nexus-panel
      aria-label="Nexus live routing"
      className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex items-center gap-2 text-sm font-medium text-text">
          {running ? (
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-accent" />
            </span>
          ) : (
            <span className="inline-flex h-2.5 w-2.5 rounded-full bg-border" />
          )}
          Nexus · live routing
        </h2>
        {totals.recorded ? (
          <span className="rounded-full border border-accent/40 bg-raised px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-accent">
            recorded run
          </span>
        ) : null}
        {error ? (
          <div
            role="alert"
            className="w-full rounded-lg border border-accent/40 bg-raised px-3 py-2 text-sm text-text"
          >
            {error}
          </div>
        ) : null}
      </div>

      <p className="-mt-3 text-[11px] text-muted">Open models only, routed by Nexus Auto.</p>

      <TotalsRow events={rows} running={running} />

      <div>
        <h3 className="mb-2 text-[10px] uppercase tracking-wide text-muted">Routed to</h3>
        <RoutedToList events={rows} />
      </div>

      <div>
        <h3 className="mb-2 text-[10px] uppercase tracking-wide text-muted">Events</h3>
        <ul className="flex max-h-[60vh] flex-col gap-1.5 overflow-y-auto pr-1">
          {rows.map((event) => (
            <EventRow key={event.id} event={event} />
          ))}
        </ul>
        {rows.length === 0 ? <p className="text-xs text-muted">Waiting for the first event…</p> : null}
      </div>
    </section>
  );
}
