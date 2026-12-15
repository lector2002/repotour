"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TourSpec } from "@/contracts";
import { DepthControl } from "@/features/player/DepthControl";
import type { Depth } from "@/features/player/types";
import { MAP_VIEW } from "./canvasDraw";
import { prepareTour, type PreparedTour } from "./prepare";
import { createCanvas, recordVideo } from "./recordVideo";
import { buildTimeline } from "./timeline";

type Props = {
  open: boolean;
  owner: string;
  repo: string;
  spec: TourSpec;
  code: Record<string, string>;
  onClose: () => void;
};

type Phase = "setup" | "preparing" | "recording" | "done" | "error";
type Progress = { elapsedMs: number; totalMs: number };
type Result = { url: string; mime: string; extension: "mp4" | "webm" };

function seconds(ms: number): number {
  return Math.round(ms / 1000);
}

export function VideoDialog({ open, owner, repo, spec, code, onClose }: Props) {
  const [depth, setDepth] = useState<Depth>("developer");
  const [phase, setPhase] = useState<Phase>("setup");
  const [progress, setProgress] = useState<Progress>({ elapsedMs: 0, totalMs: 0 });
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const urlRef = useRef<string | null>(null);

  const estimateMs = useMemo(() => buildTimeline(spec, depth).totalMs, [spec, depth]);

  const releaseUrl = useCallback(() => {
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
  }, []);

  useEffect(() => releaseUrl, [releaseUrl]);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    releaseUrl();
    setResult(null);
    setError(null);
    setProgress({ elapsedMs: 0, totalMs: 0 });
    setPhase("setup");
  }, [releaseUrl]);

  const render = useCallback(async () => {
    releaseUrl();
    setResult(null);
    setError(null);
    setPhase("preparing");
    const controller = new AbortController();
    abortRef.current = controller;
    const canvas = canvasRef.current ?? createCanvas();
    try {
      const prepared: PreparedTour = await prepareTour(spec, code, depth, {
        width: MAP_VIEW.width,
        height: MAP_VIEW.height,
      });
      if (controller.signal.aborted) return;
      setProgress({ elapsedMs: 0, totalMs: prepared.timeline.totalMs });
      setPhase("recording");
      const output = await recordVideo(prepared, {
        canvas,
        signal: controller.signal,
        onProgress: (_, elapsedMs, totalMs) => setProgress({ elapsedMs, totalMs }),
      });
      const url = URL.createObjectURL(output.blob);
      urlRef.current = url;
      setResult({ url, mime: output.mime, extension: output.extension });
      setPhase("done");
    } catch (caught) {
      if (controller.signal.aborted) {
        setPhase("setup");
        return;
      }
      setError(caught instanceof Error ? caught.message : "The render failed.");
      setPhase("error");
    }
  }, [code, depth, releaseUrl, spec]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase("setup");
  }, []);

  const close = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  const busy = phase === "preparing" || phase === "recording";
  const percent = progress.totalMs > 0 ? Math.min(progress.elapsedMs / progress.totalMs, 1) : 0;
  const filename = `repotour-${owner}-${repo}.${result?.extension ?? "webm"}`;

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="video"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <button type="button" aria-label="Close video dialog" onClick={close} className="absolute inset-0 bg-bg/80 backdrop-blur-sm" />
          <motion.div
            role="dialog"
            aria-label="Make video"
            data-video-phase={phase}
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 16, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex w-full max-w-3xl flex-col gap-4 rounded-2xl border border-border bg-bg p-5 shadow-lift"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-text">Make video</h2>
                <p className="mt-1 text-xs text-muted">
                  A {seconds(estimateMs)} s tour of {owner}/{repo}, rendered right here in your browser.
                </p>
              </div>
              <button
                type="button"
                onClick={close}
                className="rounded-full border border-border bg-raised px-2.5 py-0.5 text-xs text-muted hover:text-text"
              >
                Close
              </button>
            </div>

            {phase === "setup" || phase === "preparing" || phase === "error" ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <DepthControl depth={depth} onChange={setDepth} />
                <button
                  type="button"
                  onClick={render}
                  disabled={busy}
                  className="rounded-full border border-accent/50 bg-accent px-4 py-1.5 text-xs font-semibold text-bg shadow-glow hover:bg-accent-glow disabled:opacity-50"
                >
                  {phase === "preparing" ? "Preparing…" : "Render"}
                </button>
              </div>
            ) : null}

            <div className={busy || phase === "done" ? "flex flex-col gap-3" : "hidden"}>
              <canvas
                ref={canvasRef}
                width={1280}
                height={720}
                className={busy ? "aspect-video w-full rounded-xl border border-border bg-surface" : "hidden"}
              />
              {busy ? (
                <div className="flex flex-col gap-2">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-raised">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${Math.round(percent * 100)}%` }} />
                  </div>
                  <div className="flex items-center justify-between gap-3 text-xs text-muted">
                    <span>
                      {phase === "preparing"
                        ? "Preparing the frames…"
                        : `Rendering ${seconds(progress.elapsedMs)} s / ${seconds(progress.totalMs)} s, keep this tab visible`}
                    </span>
                    <button type="button" onClick={cancel} className="rounded-full border border-border bg-raised px-3 py-1 text-text hover:text-accent">
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            {phase === "done" && result ? (
              <div className="flex flex-col gap-3">
                <video src={result.url} controls playsInline className="aspect-video w-full rounded-xl border border-border bg-surface" />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-mono text-[11px] text-muted">
                    {result.extension.toUpperCase()} · {Math.round(estimateMs / 1000)} s
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={reset}
                      className="rounded-full border border-border bg-raised px-3 py-1.5 text-xs text-muted hover:text-text"
                    >
                      Render again
                    </button>
                    <a
                      href={result.url}
                      download={filename}
                      data-video-download
                      className="rounded-full border border-accent/50 bg-accent px-4 py-1.5 text-xs font-semibold text-bg shadow-glow hover:bg-accent-glow"
                    >
                      Download
                    </a>
                  </div>
                </div>
              </div>
            ) : null}

            {phase === "error" ? <p className="text-xs text-red-400">{error}</p> : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
