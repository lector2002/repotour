"use client";

import { useEffect, useRef, useState } from "react";
import type { AnalysisErrorKind, NexusEvent } from "@/contracts";
import type { AnalysisProgress, AnalysisState, AnalysisStatus } from "./types";
import { nextStatusOnStreamError } from "./streamStatus";

const LOST_MESSAGE = "Connection lost. Reload to try again.";

export function useAnalysis(owner: string, repo: string): AnalysisState {
  const [events, setEvents] = useState<NexusEvent[]>([]);
  const [progress, setProgress] = useState<AnalysisProgress | null>(null);
  const [status, setStatus] = useState<AnalysisStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<AnalysisErrorKind | null>(null);
  const [sha, setSha] = useState<string | null>(null);
  const active = useRef(true);
  const statusRef = useRef<AnalysisStatus>("idle");
  statusRef.current = status;

  useEffect(() => {
    active.current = true;
    setEvents([]);
    setProgress(null);
    setStatus("running");
    setError(null);
    setErrorKind(null);
    setSha(null);

    const source = new EventSource(`/api/analyze?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repo)}`);

    const onNexus = (raw: MessageEvent<string>) => {
      if (!active.current) return;
      setStatus((current) => (current === "reconnecting" ? "running" : current));
      try {
        const event = JSON.parse(raw.data) as NexusEvent;
        setEvents((prev) => {
          const index = prev.findIndex((entry) => entry.id === event.id);
          if (index === -1) return [event, ...prev];
          const next = [...prev];
          next[index] = event;
          return next;
        });
      } catch {
        return;
      }
    };
    const onProgressEvent = (raw: MessageEvent<string>) => {
      if (!active.current) return;
      setStatus((current) => (current === "reconnecting" ? "running" : current));
      try {
        setProgress(JSON.parse(raw.data) as AnalysisProgress);
      } catch {
        return;
      }
    };
    const onDone = (raw: MessageEvent<string>) => {
      if (!active.current) return;
      try {
        setSha((JSON.parse(raw.data) as { sha: string }).sha);
      } catch {
        setSha(null);
      }
      setStatus("done");
      source.close();
    };
    const onError = (raw: MessageEvent<string>) => {
      if (!active.current) return;
      let message = "Analysis failed.";
      let kind: AnalysisErrorKind = "other";
      try {
        const parsed = JSON.parse(raw.data) as { message?: string; kind?: AnalysisErrorKind };
        if (parsed.message) message = parsed.message;
        if (parsed.kind) kind = parsed.kind;
      } catch {
        return;
      }
      setError(message);
      setErrorKind(kind);
      setStatus("error");
      source.close();
    };

    source.addEventListener("nexus", onNexus);
    source.addEventListener("progress", onProgressEvent);
    source.addEventListener("done", onDone);
    source.addEventListener("error", (raw) => {
      if (raw instanceof MessageEvent && raw.data) {
        onError(raw as MessageEvent<string>);
        return;
      }
      if (!active.current) return;
      const next = nextStatusOnStreamError(source.readyState, statusRef.current);
      setStatus(next);
      if (next === "error") {
        setError(LOST_MESSAGE);
        setErrorKind("network");
      }
    });

    return () => {
      active.current = false;
      source.close();
    };
  }, [owner, repo]);

  return { events, progress, status, error, errorKind, sha };
}
