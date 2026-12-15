"use client";

import { useEffect, useRef, useState } from "react";
import type { NexusEvent } from "@/contracts";
import type { AnalysisProgress, AnalysisState, AnalysisStatus } from "./types";

export function useAnalysis(owner: string, repo: string): AnalysisState {
  const [events, setEvents] = useState<NexusEvent[]>([]);
  const [progress, setProgress] = useState<AnalysisProgress | null>(null);
  const [status, setStatus] = useState<AnalysisStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [sha, setSha] = useState<string | null>(null);
  const active = useRef(true);

  useEffect(() => {
    active.current = true;
    setEvents([]);
    setStatus("running");
    setError(null);
    setSha(null);
    setProgress(null);

    const source = new EventSource(`/api/analyze?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repo)}`);

    const onNexus = (raw: MessageEvent<string>) => {
      if (!active.current) return;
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
      try {
        message = (JSON.parse(raw.data) as { message: string }).message || message;
      } catch {
        return;
      }
      setError(message);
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
      setError("Connection lost.");
      setStatus("error");
    });

    return () => {
      active.current = false;
      source.close();
    };
  }, [owner, repo]);

  return { events, progress, status, error, sha };
}
