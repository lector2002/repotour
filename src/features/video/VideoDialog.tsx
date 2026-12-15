"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TourSpec } from "@/contracts";
import { DepthControl } from "@/features/player/DepthControl";
import type { Depth } from "@/features/player/types";
import { MAP_VIEW } from "./canvasDraw";
import { prepareTour, type PreparedTour } from "./prepare";
import { createCanvas, recordVideo } from "./recordVideo";
import { renderFrame } from "./renderFrame";
import { INTRO_MS, buildTimeline } from "./timeline";

type Props = {
  open: boolean;
  owner: string;
  repo: string;
  spec: TourSpec;
  code: Record<string, string>;
  depth: Depth;
  onDepth: (depth: Depth) => void;
  onClose: () => void;
};

type Phase = "setup" | "preparing" | "recording" | "done" | "error";
type Progress = { elapsedMs: number; totalMs: number };
type Result = { url: string; mime: string; extension: "mp4" | "webm" };

const DEPTH_WORD: Record<Depth, string> = { beginner: "Beginner", developer: "Developer", expert: "Expert" };

function seconds(ms: number): number {
  return Math.round(ms / 1000);
}

function posterFor(prepared: PreparedTour): string | null {
  try {
    const canvas = createCanvas();
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    renderFrame(ctx, prepared, INTRO_MS + 1200);
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" className="h-4 w-4">
      <path d="m4 4 8 8M12 4l-8 8" />
    </svg>
  );
}

export function VideoDialog({ open, owner, repo, spec, code, depth, onDepth, onClose }: Props) {
  const [phase, setPhase] = useState<Phase>("setup");
  const [progress, setProgress] = useState<Progress>({ elapsedMs: 0, totalMs: 0 });
  const [result, setResult] = useState<Result | null>(null);
  const [poster, setPoster] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [depthOpen, setDepthOpen] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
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
    setPoster(null);
    setError(null);
    setProgress({ elapsedMs: 0, totalMs: 0 });
    setDepthOpen(false);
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
      setPoster(posterFor(prepared));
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

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    return () => opener?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && phase !== "recording") close();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close, open, phase]);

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
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
        >
          <button type="button" aria-label="Close video dialog" onClick={close} className="absolute inset-0 bg-bg/80 backdrop-blur-sm" />
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-label="Make video"
            tabIndex={-1}
            data-video-phase={phase}
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex w-full max-w-3xl flex-col gap-4 rounded-t-2xl bg-raised p-4 shadow-overlay ring-1 ring-overlay-border sm:rounded-2xl sm:p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-xl font-semibold leading-tight text-text">Make video</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  Renders in this tab with the player&apos;s narration. About 90 s; keep the tab visible.
                </p>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Close"
                title="Close"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-text sm:h-9 sm:w-9"
              >
                <CloseIcon />
              </button>
            </div>

            {phase === "setup" || phase === "preparing" || phase === "error" ? (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2 text-sm text-muted">
                  <span>
                    Depth: <span className="text-text">{DEPTH_WORD[depth]}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setDepthOpen((value) => !value)}
                    aria-expanded={depthOpen}
                    className="flex min-h-6 items-center text-sm font-medium text-accent hover:text-accent-glow"
                  >
                    Change
                  </button>
                </div>
                {depthOpen ? <DepthControl depth={depth} onChange={onDepth} /> : null}
                <button
                  type="button"
                  onClick={render}
                  disabled={busy}
                  className="flex h-11 w-fit items-center rounded-lg bg-accent px-5 text-sm font-semibold text-bg hover:bg-accent-glow disabled:opacity-50"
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
                className={busy ? "aspect-video w-full rounded-xl bg-surface ring-1 ring-border" : "hidden"}
              />
              {busy ? (
                <div className="flex flex-col gap-2">
                  <div className="h-1 w-full overflow-hidden rounded-full bg-surface">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${Math.round(percent * 100)}%` }} />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-sm tabular-nums text-muted">
                      {phase === "preparing"
                        ? "Preparing the frames…"
                        : `${seconds(progress.elapsedMs)} s / ${seconds(progress.totalMs)} s`}
                    </span>
                    <button type="button" onClick={cancel} className="flex min-h-6 items-center text-sm font-medium text-muted hover:text-text">
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            {phase === "done" && result ? (
              <div className="flex flex-col gap-3">
                <video
                  src={result.url}
                  poster={poster ?? undefined}
                  preload="metadata"
                  controls
                  playsInline
                  className="aspect-video w-full rounded-xl bg-surface pb-12 ring-1 ring-border"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-mono text-sm tabular-nums text-muted">
                    {result.extension.toUpperCase()} · {Math.round(estimateMs / 1000)} s
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={reset}
                      className="flex min-h-9 items-center rounded-lg px-3 text-sm text-muted hover:text-text"
                    >
                      Render again
                    </button>
                    <a
                      href={result.url}
                      download={filename}
                      data-video-download
                      className="flex h-11 items-center rounded-lg bg-accent px-4 text-sm font-semibold text-bg hover:bg-accent-glow"
                    >
                      Download
                    </a>
                  </div>
                </div>
              </div>
            ) : null}

            {phase === "error" ? <p className="text-sm text-error">{error}</p> : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
