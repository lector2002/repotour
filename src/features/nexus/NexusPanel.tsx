"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import type { NexusEvent } from "@/contracts";
import { computeTotals, elapsedMs, formatDuration, formatTokens, modelCounts } from "./totals";
import { dedupeEvents } from "./events";
import { providerLabel, routeNote } from "./provider";

const FADE_MS = 0.16;
const LABEL_MAX = 40;

function middleTruncate(label: string): string {
  if (label.length <= LABEL_MAX) return label;
  const head = Math.ceil((LABEL_MAX - 1) * 0.4);
  const tail = LABEL_MAX - 1 - head;
  return `${label.slice(0, head)}…${label.slice(-tail)}`;
}

function splitPath(label: string): { dir: string; base: string } {
  const shown = middleTruncate(label);
  const cut = shown.lastIndexOf("/");
  if (cut < 0) return { dir: "", base: shown };
  return { dir: shown.slice(0, cut + 1), base: shown.slice(cut + 1) };
}

function EventRow({
  event,
  dominant,
  index,
}: {
  event: NexusEvent;
  dominant: string | null;
  index: number;
}) {
  const { dir, base } = splitPath(event.label);
  const showModel = Boolean(event.model) && event.model !== dominant;
  const via = event.model ? `${event.model} · ${providerLabel(event)}` : undefined;
  return (
    <motion.li
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: FADE_MS, ease: "easeOut" }}
      data-nexus-event={event.stage}
      data-status={event.status}
      data-cached={event.cached ? "true" : undefined}
      data-provider={event.provider}
      title={via}
      className="flex h-9 shrink-0 items-center gap-3"
    >
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <span className="w-4 shrink-0 font-mono text-xs text-tertiary">{String(index + 1).padStart(2, "0")}</span>
        <span className="min-w-0 shrink truncate font-mono text-[13px] text-text" title={event.label}>
          {dir ? <span className="text-tertiary">{dir}</span> : null}
          {base}
        </span>
        {showModel ? (
          <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted">
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-model-2" />
            <span className="max-w-24 truncate font-mono">{event.model}</span>
          </span>
        ) : null}
      </span>
      <span
        title="tokens"
        className="w-12 shrink-0 text-right font-mono text-xs tabular-nums whitespace-nowrap text-muted"
      >
        {event.completionTokens ? formatTokens(event.completionTokens) : ""}
      </span>
      <span
        title="time"
        className="w-14 shrink-0 text-right font-mono text-xs tabular-nums whitespace-nowrap text-muted"
      >
        {event.ms !== undefined ? formatDuration(event.ms) : ""}
      </span>
    </motion.li>
  );
}

function ModelBar({ events }: { events: NexusEvent[] }) {
  const counts = modelCounts(events);
  const total = counts.reduce((sum, entry) => sum + entry.calls, 0);
  if (counts.length === 0 || total === 0) {
    return <div aria-hidden className="h-1.5 w-full rounded-full bg-border" />;
  }
  return (
    <ul aria-label="Calls per model" className="flex flex-col gap-3">
      <li aria-hidden className="flex h-1.5 w-full overflow-hidden rounded-full bg-border">
        {counts.map((entry, index) => (
          <span
            key={`${entry.model}-${entry.provider ?? ""}`}
            style={{ width: `${(entry.calls / total) * 100}%` }}
            className={index === 0 ? "bg-accent" : index === 1 ? "bg-model-2" : "bg-tertiary"}
          />
        ))}
      </li>
      {counts.map((entry, index) => (
        <li
          key={`${entry.model}-${entry.provider ?? ""}`}
          data-model={entry.model}
          data-provider={entry.provider}
          data-calls={entry.calls}
          className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted"
        >
          <span
            aria-hidden
            className={`size-2 shrink-0 rounded-full ${
              index === 0 ? "bg-accent" : index === 1 ? "bg-model-2" : "bg-tertiary"
            }`}
          />
          <span className="min-w-0 truncate font-mono text-xs text-text" title={entry.model}>
            {entry.model}
          </span>
          <span className="shrink-0 font-mono text-xs tabular-nums text-muted">{entry.calls}</span>
          {entry.provider ? (
            <span className="min-w-0 basis-full truncate pl-4 text-xs text-warning">{providerLabel(entry)}</span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function NexusPanel({
  events,
  running,
  replayDone = null,
}: {
  events: NexusEvent[];
  running: boolean;
  error?: string | null;
  replayDone?: number | null;
}) {
  const rows = dedupeEvents(events);
  const totals = computeTotals(rows);
  const models = modelCounts(rows).length;
  const cacheNote = rows.find((event) => event.cached || event.label.startsWith("Cache hit"))?.label ?? null;
  const listed = rows.filter((event) => event.stage !== "ingest" && event.cached !== true);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [running]);

  const seconds = (elapsedMs(totals, now) / 1000).toFixed(1);
  const dominant = modelCounts(rows)[0]?.model ?? null;
  const shownCalls = replayDone !== null ? replayDone : totals.calls;

  return (
    <section
      data-nexus-panel
      aria-label="Nexus live routing"
      className="panel flex flex-col gap-4 rounded-xl p-4 sm:p-5"
    >
      <h2 className="sr-only">Nexus routing</h2>

      {totals.recorded ? (
        <p className="w-fit rounded-full px-2.5 py-0.5 text-xs text-warning shadow-[inset_0_0_0_1px_rgba(251,191,36,0.45)]">
          Recorded run
        </p>
      ) : null}

      <div>
        <p className="font-display text-xl font-semibold text-text">
          {shownCalls} calls, {models} open models, {seconds} s
        </p>
        <p data-route-note className="mt-1 text-sm text-muted">{routeNote(modelCounts(rows))}</p>
        <p className="mt-2 flex flex-wrap gap-x-4 font-mono text-xs text-muted">
          <span className="whitespace-nowrap">Tokens in {formatTokens(totals.promptTokens)}</span>
          <span className="whitespace-nowrap">Tokens out {formatTokens(totals.completionTokens)}</span>
        </p>
      </div>

      <ModelBar events={rows} />

      <div className="flex flex-col">
        {cacheNote ? <p className="mb-1 truncate font-mono text-xs text-tertiary">{cacheNote}</p> : null}
        <div className="mb-1 flex items-center gap-3 text-xs text-tertiary">
          <span className="min-w-0 flex-1">Call</span>
          <span className="w-12 shrink-0 text-right">Tokens</span>
          <span className="w-14 shrink-0 text-right">Time</span>
        </div>
        <ul className="flex max-h-[55vh] flex-col divide-y divide-border overflow-y-auto">
          {listed.map((event, index) => (
            <EventRow key={event.id} event={event} dominant={dominant} index={index} />
          ))}
        </ul>
        {listed.length === 0 ? <p className="py-2 text-sm text-muted">Waiting for the first event…</p> : null}
      </div>
    </section>
  );
}
