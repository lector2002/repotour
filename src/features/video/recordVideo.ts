import { FRAME_HEIGHT, FRAME_WIDTH } from "./canvasDraw";
import type { PreparedTour } from "./prepare";
import { renderFrame } from "./renderFrame";

export type VideoStatus = "idle" | "recording" | "done" | "error";

export type VideoState = {
  status: VideoStatus;
  progress: number;
  mime: string;
  size: number;
  durationMs: number;
  error?: string;
};

export type RecordResult = { blob: Blob; mime: string; extension: "mp4" | "webm" };

export type RecordOptions = {
  onProgress?: (progress: number, elapsedMs: number, totalMs: number) => void;
  signal?: AbortSignal;
  canvas?: HTMLCanvasElement;
  bitrate?: number;
};

const MIME_PREFERENCE = ["video/mp4;codecs=avc1", "video/webm;codecs=vp9", "video/webm"];
const FALLBACK_MIME = "video/webm";
const BITRATE = 5_000_000;

export function pickMime(supported: (mime: string) => boolean): string {
  return MIME_PREFERENCE.find((mime) => supported(mime)) ?? FALLBACK_MIME;
}

export function extensionForMime(mime: string): "mp4" | "webm" {
  return mime.startsWith("video/mp4") ? "mp4" : "webm";
}

declare global {
  interface Window {
    __repotourVideo?: VideoState;
  }
}

function publish(state: VideoState): void {
  if (typeof window !== "undefined") window.__repotourVideo = state;
}

export function createCanvas(width = FRAME_WIDTH, height = FRAME_HEIGHT): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export async function recordVideo(prepared: PreparedTour, options: RecordOptions = {}): Promise<RecordResult> {
  const canvas = options.canvas ?? createCanvas();
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available.");

  const totalMs = prepared.timeline.totalMs;
  const supported = (mime: string) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(mime);
  const mime = pickMime(supported);
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: options.bitrate ?? BITRATE });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };

  let raf = 0;
  const state: VideoState = { status: "recording", progress: 0, mime, size: 0, durationMs: 0 };
  publish(state);

  const stopped = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
    recorder.onerror = () => reject(new Error("The recorder failed."));
  });

  const draw = (elapsedMs: number) => {
    renderFrame(ctx, prepared, elapsedMs);
    const progress = Math.min(elapsedMs / totalMs, 1);
    state.progress = progress;
    state.durationMs = Math.round(Math.min(elapsedMs, totalMs));
    publish({ ...state });
    options.onProgress?.(progress, Math.min(elapsedMs, totalMs), totalMs);
  };

  renderFrame(ctx, prepared, 0);
  recorder.start(250);
  const startedAt = performance.now();

  return new Promise<RecordResult>((resolve, reject) => {
    const finish = () => {
      window.cancelAnimationFrame(raf);
      if (recorder.state !== "inactive") recorder.stop();
      stream.getTracks().forEach((track) => track.stop());
    };

    const abort = () => {
      finish();
      const error = new Error("Recording canceled.");
      state.status = "error";
      state.error = "canceled";
      publish({ ...state });
      reject(error);
    };

    if (options.signal) {
      if (options.signal.aborted) {
        abort();
        return;
      }
      options.signal.addEventListener("abort", abort, { once: true });
    }

    const tick = () => {
      const elapsed = performance.now() - startedAt;
      if (elapsed >= totalMs) {
        draw(totalMs);
        finish();
        return;
      }
      draw(elapsed);
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);

    stopped
      .then((blob) => {
        if (options.signal?.aborted) return;
        state.status = "done";
        state.progress = 1;
        state.size = blob.size;
        state.durationMs = totalMs;
        publish({ ...state });
        resolve({ blob, mime, extension: extensionForMime(mime) });
      })
      .catch((error: unknown) => {
        state.status = "error";
        state.error = error instanceof Error ? error.message : "The recorder failed.";
        publish({ ...state });
        reject(error instanceof Error ? error : new Error("The recorder failed."));
      });
  });
}
