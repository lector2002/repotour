"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { TourSpec, VideoScript } from "@/contracts";
import { DepthControl } from "@/features/player/DepthControl";
import type { Depth } from "@/features/player/types";
import { loadFonts, type LoadedFonts } from "./fonts";
import { FRAME_HEIGHT, FRAME_WIDTH } from "./layout";
import { prepareTour, type PreparedTour } from "./prepare";
import { createCanvas, recordVideo } from "./recordVideo";
import { renderFrame } from "./renderFrame";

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

const DEPTH_WORD: Record<Depth, string> = { beginner: "Beginner", developer: "Developer", expert: "Expert" };
const BITRATE = 10_000_000;

const VOICE_NOTICE = "The voice could not be made, so this video has captions only.";

type VoiceLine = { key: string; durationMs: number; wav: string };
type VoiceReply = { lines: VoiceLine[]; notice: string | null };

declare global {
  interface Window {
    __repotourPreview?: (tMs: number) => string;
    __repotourScenes?: { kind: string; startMs: number; durationMs: number }[];
    __repotourVoice?: { key: string; startMs: number; durationMs: number; audioMs: number | null }[];
  }
}

function seconds(ms: number): number {
  return Math.round(ms / 1000);
}

function bigPictureStart(prepared: PreparedTour): number {
  const scene = prepared.timeline.scenes.find((entry) => entry.kind === "big-picture");
  return scene ? scene.startMs + 3000 : 3000;
}

function posterFor(prepared: PreparedTour, fonts: LoadedFonts): string | null {
  try {
    const canvas = createCanvas();
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    renderFrame(ctx, prepared, fonts, bigPictureStart(prepared));
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

function exposeHooks(prepared: PreparedTour, fonts: LoadedFonts, durations: Record<string, number>): void {
  if (typeof window === "undefined") return;
  window.__repotourScenes = prepared.timeline.scenes.map((scene) => ({
    kind: scene.kind,
    startMs: scene.startMs,
    durationMs: scene.durationMs,
  }));
  window.__repotourVoice = prepared.timeline.slots
    .filter((slot) => slot.key !== "picture-hold" && slot.key !== "flow-tail")
    .map((slot) => ({
      key: slot.key,
      startMs: slot.startMs,
      durationMs: slot.durationMs,
      audioMs: durations[slot.key] ?? null,
    }));
  window.__repotourPreview = (tMs: number) => {
    const canvas = createCanvas();
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    renderFrame(ctx, prepared, fonts, tMs);
    return canvas.toDataURL("image/png");
  };
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" className="h-4 w-4">
      <path d="m4 4 8 8M12 4l-8 8" />
    </svg>
  );
}

async function fetchScript(owner: string, repo: string, signal: AbortSignal): Promise<{ script: VideoScript; notice: string | null }> {
  const response = await fetch("/api/video-script", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ owner, repo }),
    signal,
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok || !body || typeof body !== "object" || !("script" in body)) {
    const message = body && typeof body === "object" && "message" in body && typeof (body as { message: unknown }).message === "string"
      ? (body as { message: string }).message
      : "The video script could not be generated.";
    throw new Error(message);
  }
  const payload = body as { script: VideoScript; notice?: string };
  return { script: payload.script, notice: payload.notice ?? null };
}

async function fetchVoice(owner: string, repo: string, depth: Depth, signal: AbortSignal): Promise<VoiceReply> {
  try {
    const response = await fetch("/api/video-voice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ owner, repo, depth }),
      signal,
    });
    const body = (await response.json().catch(() => null)) as { lines?: VoiceLine[]; notice?: string } | null;
    if (!response.ok || !body || !Array.isArray(body.lines)) {
      return { lines: [], notice: body?.notice ?? VOICE_NOTICE };
    }
    return { lines: body.lines, notice: body.notice ?? null };
  } catch (error) {
    if (signal.aborted) throw error;
    return { lines: [], notice: VOICE_NOTICE };
  }
}

function audioContextForDecode(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

async function decodeVoice(lines: VoiceLine[]): Promise<{ buffers: Map<string, AudioBuffer>; durations: Record<string, number>; notice: string | null }> {
  const buffers = new Map<string, AudioBuffer>();
  const durations: Record<string, number> = {};
  if (lines.length === 0) return { buffers, durations, notice: null };
  const ctx = audioContextForDecode();
  if (!ctx) return { buffers, durations, notice: VOICE_NOTICE };
  try {
    for (const line of lines) {
      const binary = atob(line.wav);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
      const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      const buffer = await ctx.decodeAudioData(data);
      buffers.set(line.key, buffer);
      durations[line.key] = Math.max(1, Math.round(buffer.duration * 1000));
    }
  } catch {
    return { buffers: new Map(), durations: {}, notice: VOICE_NOTICE };
  } finally {
    void ctx.close().catch(() => undefined);
  }
  return { buffers, durations, notice: null };
}

export function VideoDialog({ open, owner, repo, spec, code, onClose }: Props) {
  const [phase, setPhase] = useState<Phase>("setup");
  const [videoDepth, setVideoDepth] = useState<Depth>("beginner");
  const [voice, setVoice] = useState(true);
  const [preparingText, setPreparingText] = useState("Writing the video script with Nexus…");
  const [progress, setProgress] = useState<Progress>({ elapsedMs: 0, totalMs: 0 });
  const [result, setResult] = useState<Result | null>(null);
  const [poster, setPoster] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [depthOpen, setDepthOpen] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const urlRef = useRef<string | null>(null);

  useEffect(() => {
    if (open) {
      setVideoDepth("beginner");
      setVoice(true);
    }
  }, [open]);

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
    setNotice(null);
    setProgress({ elapsedMs: 0, totalMs: 0 });
    setDepthOpen(false);
    setPhase("setup");
  }, [releaseUrl]);

  const render = useCallback(async () => {
    releaseUrl();
    setResult(null);
    setError(null);
    setNotice(null);
    setPreparingText("Writing the video script with Nexus…");
    setPhase("preparing");
    const controller = new AbortController();
    abortRef.current = controller;
    const canvas = canvasRef.current ?? createCanvas();
    try {
      const { script, notice: scriptNotice } = await fetchScript(owner, repo, controller.signal);
      if (controller.signal.aborted) return;

      let buffers: Map<string, AudioBuffer> | undefined;
      let durations: Record<string, number> = {};
      let voiceNotice: string | null = null;
      if (voice) {
        setPreparingText("Recording the voice…");
        const reply = await fetchVoice(owner, repo, videoDepth, controller.signal);
        if (controller.signal.aborted) return;
        voiceNotice = reply.notice;
        if (reply.lines.length > 0) {
          const decoded = await decodeVoice(reply.lines);
          if (controller.signal.aborted) return;
          if (decoded.notice) voiceNotice = decoded.notice;
          if (decoded.buffers.size > 0) {
            buffers = decoded.buffers;
            durations = decoded.durations;
          }
        }
      }
      setNotice(voiceNotice ?? scriptNotice);

      const fonts = await loadFonts();
      const prepared = await prepareTour(spec, code, script, videoDepth, durations);
      if (controller.signal.aborted) return;
      exposeHooks(prepared, fonts, durations);

      setPoster(posterFor(prepared, fonts));
      setProgress({ elapsedMs: 0, totalMs: prepared.timeline.totalMs });
      setPhase("recording");
      const output = await recordVideo(prepared, {
        canvas,
        fonts,
        bitrate: BITRATE,
        signal: controller.signal,
        audio: buffers,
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
  }, [code, owner, repo, releaseUrl, spec, videoDepth, voice]);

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
                  A 60 to 90 s captioned explainer, written by Nexus. Sound-off friendly; keep the tab visible.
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
                  {phase === "preparing" ? preparingText : "Render"}
                </button>
              </div>
            ) : null}

            <div className={busy || phase === "done" ? "flex flex-col gap-3" : "hidden"}>
              <canvas
                ref={canvasRef}
                width={FRAME_WIDTH}
                height={FRAME_HEIGHT}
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
                        ? preparingText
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
                {notice ? (
                  <p className="text-sm text-warning">
                    {notice === VOICE_NOTICE ? VOICE_NOTICE : "Nexus was busy, so this video uses a simpler script."}
                  </p>
                ) : null}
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
                    {result.extension.toUpperCase()} · {seconds(progress.totalMs)} s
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
