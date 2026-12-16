import { FRAME_HEIGHT, FRAME_WIDTH } from "./layout";
import type { PreparedTour } from "./prepare";
import { renderFrame } from "./renderFrame";
import type { LoadedFonts } from "./fonts";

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
  fonts?: LoadedFonts;
  audio?: Map<string, AudioBuffer>;
};

const MIME_PREFERENCE = ["video/mp4;codecs=avc1", "video/webm;codecs=vp9", "video/webm"];
const AUDIO_MIME_PREFERENCE = [
  "video/mp4;codecs=avc1,mp4a.40.2",
  "video/webm;codecs=vp9,opus",
  ...MIME_PREFERENCE,
];
const FALLBACK_MIME = "video/webm";
const BITRATE = 10_000_000;

export function pickMime(supported: (mime: string) => boolean, withAudio = false): string {
  const list = withAudio ? AUDIO_MIME_PREFERENCE : MIME_PREFERENCE;
  return list.find((mime) => supported(mime)) ?? FALLBACK_MIME;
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
  const fonts: LoadedFonts =
    options.fonts ?? { sans: "'Instrument Sans', sans-serif", body: "'Inter', sans-serif", mono: "'JetBrains Mono', monospace" };

  const totalMs = prepared.timeline.totalMs;
  const audio = options.audio && options.audio.size > 0 ? options.audio : null;
  const supported = (mime: string) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(mime);
  const stream = canvas.captureStream(30);
  let audioContext: AudioContext | null = null;
  let audioDestination: MediaStreamAudioDestinationNode | null = null;
  if (audio) {
    const AudioContextCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextCtor) {
      audioContext = new AudioContextCtor();
      audioDestination = audioContext.createMediaStreamDestination();
      const track = audioDestination.stream.getAudioTracks()[0];
      if (track) stream.addTrack(track);
    }
  }
  const mime = pickMime(supported, audioDestination !== null);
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
    renderFrame(ctx, prepared, fonts, elapsedMs);
    const progress = Math.min(elapsedMs / totalMs, 1);
    state.progress = progress;
    state.durationMs = Math.round(Math.min(elapsedMs, totalMs));
    publish({ ...state });
    options.onProgress?.(progress, Math.min(elapsedMs, totalMs), totalMs);
  };

  renderFrame(ctx, prepared, fonts, 0);
  if (audioContext) {
    try {
      if (audioContext.state === "suspended") await audioContext.resume();
    } catch {
      audioContext = null;
    }
  }
  recorder.start(250);
  const startedAt = performance.now();
  if (audio && audioContext && audioDestination) {
    const base = audioContext.currentTime;
    for (const slot of prepared.timeline.slots) {
      if (!slot.spoken) continue;
      const buffer = audio.get(slot.key);
      if (!buffer) continue;
      const source = audioContext.createBufferSource();
      source.buffer = buffer;
      source.connect(audioDestination);
      source.start(base + slot.startMs / 1000);
    }
  }

  const closeAudio = () => {
    if (audioContext) {
      void audioContext.close().catch(() => undefined);
      audioContext = null;
      audioDestination = null;
    }
  };

  return new Promise<RecordResult>((resolve, reject) => {
    const finish = () => {
      window.cancelAnimationFrame(raf);
      if (recorder.state !== "inactive") recorder.stop();
      stream.getTracks().forEach((track) => track.stop());
      window.setTimeout(closeAudio, 300);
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
        closeAudio();
        if (options.signal?.aborted) return;
        state.status = "done";
        state.progress = 1;
        state.size = blob.size;
        state.durationMs = totalMs;
        publish({ ...state });
        resolve({ blob, mime, extension: extensionForMime(mime) });
      })
      .catch((error: unknown) => {
        closeAudio();
        state.status = "error";
        state.error = error instanceof Error ? error.message : "The recorder failed.";
        publish({ ...state });
        reject(error instanceof Error ? error : new Error("The recorder failed."));
      });
  });
}
