"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { AnalysisErrorKind, NexusEvent } from "@/contracts";
import { ErrorIcon, StatusScreen } from "@/features/status/StatusScreen";
import { NexusPanel } from "./NexusPanel";
import { viaLabel } from "./provider";
import { StageRail } from "./ProgressBar";
import { rememberedFileCount, type KnownFileCount } from "./stages";
import { useAnalysis } from "./useAnalysis";

function TryAgain() {
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="flex h-11 items-center rounded-lg bg-accent px-5 text-sm font-medium text-bg hover:bg-accent-glow"
    >
      Try again
    </button>
  );
}

function Disclosure({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="w-full">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex min-h-9 items-center text-sm font-medium text-muted hover:text-text"
      >
        {open ? "Hide the calls so far" : "Show the calls so far"}
      </button>
      {open ? <div className="w-full max-w-[720px]">{children}</div> : null}
    </div>
  );
}

type ErrorContent = {
  title: string;
  sentence: React.ReactNode;
  toursFirst: boolean;
  tryAgain: boolean;
};

const ERROR_COPY: Record<AnalysisErrorKind, (message: string) => ErrorContent> = {
  "not-found": () => ({
    title: "We could not open this repo",
    sentence: "It may be private, renamed, or misspelled. RepoTour reads public GitHub repos.",
    toursFirst: false,
    tryAgain: false,
  }),
  cap: (message) => ({
    title: "Nexus is at its usage limit",
    sentence: <>{message} The ready-made tours below play now.</>,
    toursFirst: true,
    tryAgain: false,
  }),
  "too-large": () => ({
    title: "This repo is too large to tour",
    sentence: "RepoTour reads repos up to 60 MB. Try a smaller one or a ready-made tour.",
    toursFirst: false,
    tryAgain: false,
  }),
  empty: (message) => ({
    title: "Nothing to tour here",
    sentence: message,
    toursFirst: false,
    tryAgain: false,
  }),
  github: (message) => ({
    title: "The analysis stopped",
    sentence: message,
    toursFirst: false,
    tryAgain: true,
  }),
  network: (message) => ({
    title: "The analysis stopped",
    sentence: message,
    toursFirst: false,
    tryAgain: true,
  }),
  other: (message) => ({
    title: "The analysis stopped",
    sentence: message,
    toursFirst: false,
    tryAgain: true,
  }),
};

function AnalysisError({
  owner,
  repo,
  content,
  events,
  calls,
}: {
  owner: string;
  repo: string;
  content: ErrorContent;
  events: NexusEvent[];
  calls: number;
}) {
  return (
    <div data-analysis-status="error" className="flex min-h-dvh flex-col">
      <StatusScreen
        icon={<ErrorIcon />}
        title={content.title}
        sentence={
          <>
            {content.sentence}
            {calls === 0 ? " Nothing was spent." : null}
          </>
        }
        formValue={`${owner}/${repo}`}
        toursFirst={content.toursFirst}
      >
        {content.tryAgain ? <TryAgain /> : null}
        {events.length > 0 ? (
          <Disclosure>
            <NexusPanel events={events} running={false} />
          </Disclosure>
        ) : null}
      </StatusScreen>
    </div>
  );
}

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
  const { events, progress, status, error, errorKind } = useAnalysis(owner, repo);
  const running = status === "idle" || status === "running" || status === "reconnecting";
  const openRef = useRef<HTMLButtonElement>(null);
  const lastFilesRef = useRef<KnownFileCount | null>(null);

  useEffect(() => {
    if (status === "done" && !hold) onDone?.();
  }, [status, hold, onDone]);

  useEffect(() => {
    if (status === "done" && hold) openRef.current?.focus();
  }, [hold, status]);

  if (status === "error" && error) {
    const content = (ERROR_COPY[errorKind ?? "other"] ?? ERROR_COPY.other)(error);
    const calls = events.filter((event) => event.stage !== "ingest").length;
    return <AnalysisError owner={owner} repo={repo} content={content} events={events} calls={calls} />;
  }

  const recorded = events.some((event) => event.recorded);
  const fallbackCall = events.find((event) => event.provider);
  const route = fallbackCall ? `${viaLabel(fallbackCall)} (Nexus is at its cap)` : "Nexus";
  const knownFiles = rememberedFileCount(`${owner}/${repo}`, progress, events, lastFilesRef.current);
  lastFilesRef.current = knownFiles;
  const files = knownFiles?.count ?? null;
  const reconnecting = status === "reconnecting";
  const replaying = progress?.message === "Replaying recorded run" && progress.total > 0;
  const replayDone = replaying ? Math.min(progress.done, progress.total) : null;

  return (
    <div
      data-analysis-status={status}
      className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10"
    >
      <header className="flex flex-col gap-2">
        <Link href="/" className="w-fit text-sm text-muted hover:text-accent">
          RepoTour
        </Link>
        <h1 className="break-all font-mono text-[28px] leading-tight text-text">
          {owner}/{repo}
        </h1>
        <p
          aria-live={reconnecting ? "polite" : undefined}
          className={`text-base ${reconnecting ? "text-warning" : "text-muted"}`}
        >
          {reconnecting
            ? "Connection dropped. Reconnecting…"
            : recorded
              ? fallbackCall
                ? "Replaying the recorded run for this repo, made while Nexus was at its cap. Every call below really happened."
                : "Replaying the recorded Nexus run for this repo. Every call below really happened."
              : files !== null
                ? `Reading ${files} files with open models through ${route}. Most repos take about a minute.`
                : "Fetching the repo from GitHub."}
        </p>
      </header>

      <StageRail progress={progress} events={events} complete={status === "done"} />

      {hold && status === "done" ? (
        <button
          ref={openRef}
          type="button"
          onClick={() => onDone?.()}
          className="flex h-14 w-fit items-center rounded-xl bg-accent px-6 text-base font-semibold text-bg hover:bg-accent-glow"
        >
          Open the tour
        </button>
      ) : null}

      <NexusPanel events={events} running={running} replayDone={replayDone} />
    </div>
  );
}
