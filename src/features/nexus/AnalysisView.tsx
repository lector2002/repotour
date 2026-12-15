"use client";

import Link from "next/link";
import { useEffect } from "react";
import { NexusPanel } from "@/features/nexus/NexusPanel";
import { ProgressBar } from "@/features/nexus/ProgressBar";
import { useAnalysis } from "@/features/nexus/useAnalysis";

const STATUS_LABEL: Record<string, string> = {
  idle: "Starting",
  running: "Analyzing",
  reconnecting: "Reconnecting…",
  done: "Analysis complete",
  error: "Analysis stopped",
};

export function AnalysisView({
  owner,
  repo,
  onDone,
  hold = false,
}: {
  owner: string;
  repo: string;
  onDone?: () => void;
  hold?: boolean;
}) {
  const { events, progress, status, error } = useAnalysis(owner, repo);
  const running = status === "idle" || status === "running" || status === "reconnecting";

  useEffect(() => {
    if (status === "done" && !hold) onDone?.();
  }, [status, hold, onDone]);

  return (
    <div
      data-analysis-status={status}
      className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-10 sm:px-6 sm:py-14"
    >
      <header className="flex flex-col gap-2">
        <Link href="/" className="w-fit font-mono text-xs text-muted hover:text-accent">
          ← RepoTour
        </Link>
        <h1 className="break-all font-display text-2xl font-semibold tracking-[-0.02em] text-text sm:text-3xl">
          {owner}/{repo}
        </h1>
        <p className="text-sm text-muted">
          {STATUS_LABEL[status]}
          {running ? " · reading files and routing small calls through Nexus" : null}
        </p>
      </header>

      <ProgressBar progress={progress} complete={status === "done"} />
      <NexusPanel events={events} running={running} error={error} />
      {hold && status === "done" ? (
        <button
          type="button"
          onClick={() => onDone?.()}
          className="h-11 w-fit rounded-xl border border-accent/40 bg-accent px-5 text-sm font-medium text-bg hover:bg-accent-glow"
        >
          Open the tour
        </button>
      ) : null}
    </div>
  );
}
