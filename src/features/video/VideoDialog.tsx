"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { TourSpec } from "@/contracts";
import { DepthControl } from "@/features/player/DepthControl";
import type { Depth } from "@/features/player/types";
import { dialogPhase, progressText, videoFileUrl, type DialogPhase, type RenderPhase, type RepoVideoState } from "./phase";

type Props = {
  open: boolean;
  owner: string;
  repo: string;
  spec: TourSpec;
  code: Record<string, string>;
  onClose: () => void;
};

type JobReply = {
  phase: RenderPhase;
  done: number;
  total: number;
  notice?: string;
  url?: string;
  error?: string;
};

const DEPTH_WORD: Record<Depth, string> = { beginner: "Beginner", developer: "Developer", expert: "Expert" };
const POLL_MS = 500;
const VOICE_NOTICE = "The voice could not be made, so this video is silent. Turn on subtitles in the player to read the words.";
const SCRIPT_NOTICE = "The model was busy, so this video uses a simpler script.";

declare global {
  interface Window {
    __repotourVideo?: RepoVideoState;
  }
}

function publish(state: RepoVideoState): void {
  if (typeof window !== "undefined") window.__repotourVideo = state;
}

function noticeText(notice: string | null): string | null {
  if (!notice) return null;
  return /voice|subtitles/i.test(notice) ? VOICE_NOTICE : SCRIPT_NOTICE;
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" className="h-4 w-4">
      <path d="m4 4 8 8M12 4l-8 8" />
    </svg>
  );
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error("canceled"));
      return;
    }
    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new Error("canceled"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

async function postJob(owner: string, repo: string, depth: Depth, voice: boolean, signal: AbortSignal): Promise<string> {
  const response = await fetch("/api/video-render", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ owner, repo, depth, voice }),
    signal,
  });
  const body = (await response.json().catch(() => null)) as { jobId?: string; message?: string } | null;
  if (!response.ok || !body?.jobId) throw new Error(body?.message ?? "The render could not start.");
  return body.jobId;
}

async function fetchJob(id: string, signal: AbortSignal): Promise<JobReply> {
  const response = await fetch(`/api/video-render?id=${encodeURIComponent(id)}`, { cache: "no-store", signal });
  const body = (await response.json().catch(() => null)) as JobReply | { message?: string } | null;
  if (!response.ok || !body || !("phase" in body)) {
    const message = body && "message" in body && typeof body.message === "string" ? body.message : "The render failed.";
    throw new Error(message);
  }
  return body;
}

export function VideoDialog({ open, owner, repo, onClose }: Props) {
  const [phase, setPhase] = useState<DialogPhase>("setup");
  const [videoDepth, setVideoDepth] = useState<Depth>("beginner");
  const [voice, setVoice] = useState(true);
  const [renderPhase, setRenderPhase] = useState<RenderPhase>("script");
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [depthOpen, setDepthOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const jobRef = useRef<{ id: string; controller: AbortController } | null>(null);
  const runRef = useRef(0);

  useEffect(() => {
    if (open) {
      setVideoDepth("beginner");
      setVoice(true);
    }
  }, [open]);

  const cancelJob = useCallback((remove: boolean) => {
    const job = jobRef.current;
    jobRef.current = null;
    if (!job) return;
    job.controller.abort();
    if (remove) {
      void fetch(`/api/video-render?id=${encodeURIComponent(job.id)}`, { method: "DELETE" }).catch(() => undefined);
    }
  }, []);

  const reset = useCallback(() => {
    runRef.current += 1;
    cancelJob(false);
    setRenderPhase("script");
    setDone(0);
    setTotal(0);
    setError(null);
    setNotice(null);
    setDepthOpen(false);
    setPhase("setup");
  }, [cancelJob]);

  const render = useCallback(async () => {
    cancelJob(false);
    runRef.current += 1;
    const runId = runRef.current;
    setError(null);
    setNotice(null);
    setDone(0);
    setTotal(0);
    setRenderPhase("script");
    setPhase("preparing");
    const controller = new AbortController();
    publish({ status: "recording", progress: 0, mime: "video/mp4", size: 0, durationMs: 0 });
    try {
      const jobId = await postJob(owner, repo, videoDepth, voice, controller.signal);
      if (runId !== runRef.current) return;
      jobRef.current = { id: jobId, controller };
      for (;;) {
        const reply = await fetchJob(jobId, controller.signal);
        if (runId !== runRef.current) return;
        const nextPhase = dialogPhase(reply.phase);
        setRenderPhase(reply.phase);
        setDone(reply.done);
        setTotal(reply.total);
        setPhase(nextPhase);
        if (reply.notice) setNotice(reply.notice);
        if (reply.phase === "done") {
          publish({
            status: "done",
            progress: 1,
            mime: "video/mp4",
            size: 0,
            durationMs: reply.total > 0 ? Math.round((reply.total * 1000) / 30) : 0,
          });
          jobRef.current = null;
          return;
        }
        if (reply.phase === "error") {
          const message = reply.error === "canceled" ? "The render was canceled." : reply.error ?? "The render failed.";
          setError(message);
          publish({ status: "error", progress: 0, mime: "video/mp4", size: 0, durationMs: 0, error: message });
          jobRef.current = null;
          return;
        }
        if (reply.phase === "frames" && reply.total > 0) {
          publish({
            status: "recording",
            progress: Math.min(reply.done / reply.total, 1),
            mime: "video/mp4",
            size: 0,
            durationMs: Math.round((reply.total * 1000) / 30),
          });
        }
        await wait(POLL_MS, controller.signal);
      }
    } catch (caught) {
      if (runId !== runRef.current || controller.signal.aborted) return;
      const message = caught instanceof Error ? caught.message : "The render failed.";
      setError(message);
      setPhase("error");
      publish({ status: "error", progress: 0, mime: "video/mp4", size: 0, durationMs: 0, error: message });
    }
  }, [cancelJob, owner, repo, videoDepth, voice]);

  const cancel = useCallback(() => {
    runRef.current += 1;
    cancelJob(true);
    publish({ status: "idle", progress: 0, mime: "video/mp4", size: 0, durationMs: 0 });
    setPhase("setup");
  }, [cancelJob]);

  const close = useCallback(() => {
    if (phase === "preparing" || phase === "recording") cancelJob(true);
    runRef.current += 1;
    onClose();
  }, [cancelJob, onClose, phase]);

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
  const percent = total > 0 ? Math.min(done / total, 1) : 0;
  const filename = `repotour-${owner}-${repo}-${videoDepth}.mp4`;
  const videoUrl = videoFileUrl({ owner, repo, depth: videoDepth, voice });
  const downloadUrl = videoFileUrl({ owner, repo, depth: videoDepth, voice, download: true });
  const subtitleUrl = videoFileUrl({ owner, repo, depth: videoDepth, voice, subtitles: true });
  const text = progressText(renderPhase, done, total);
  const shownNotice = noticeText(notice);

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
                  A 45 to 90 s explainer in a tiny 3D world, with voice and subtitles, written by an open model; rendered on the server.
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
                    Depth: <span className="text-text">{DEPTH_WORD[videoDepth]}</span>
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
                {depthOpen ? <DepthControl depth={videoDepth} onChange={setVideoDepth} /> : null}
                <label className="flex w-fit items-center gap-2 text-sm text-muted">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={voice}
                    onChange={(event) => setVoice(event.target.checked)}
                    className="h-4 w-4 accent-accent"
                  />
                  <span>
                    Voice: <span className="text-text">{voice ? "On" : "Off"}</span>
                  </span>
                </label>
                <button
                  type="button"
                  onClick={render}
                  disabled={busy}
                  className="flex h-11 w-fit items-center rounded-lg bg-accent px-5 text-sm font-semibold text-bg hover:bg-accent-glow disabled:opacity-50"
                >
                  {phase === "preparing" ? text : "Render"}
                </button>
              </div>
            ) : null}

            {busy ? (
              <div className="flex flex-col gap-2">
                <div className="h-1 w-full overflow-hidden rounded-full bg-surface">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${Math.round(percent * 100)}%` }} />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-sm tabular-nums text-muted">{text}</span>
                  <button type="button" onClick={cancel} className="flex min-h-6 items-center text-sm font-medium text-muted hover:text-text">
                    Cancel
                  </button>
                </div>
              </div>
            ) : null}

            {phase === "done" ? (
              <div className="flex flex-col gap-3">
                {shownNotice ? <p className="text-sm text-warning">{shownNotice}</p> : null}
                <video
                  src={videoUrl}
                  preload="metadata"
                  controls
                  playsInline
                  className="aspect-video w-full rounded-xl bg-surface ring-1 ring-border"
                >
                  <track kind="subtitles" src={subtitleUrl} srcLang="en" label="English" />
                </video>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-mono text-sm tabular-nums text-muted">
                    MP4 · {total > 0 ? Math.round((total * 1000) / 30 / 1000) : 0} s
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
                      href={downloadUrl}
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
