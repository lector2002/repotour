"use client";

import { useEffect, useRef, useState } from "react";
import type { VideoScript } from "@/contracts";
import { fetchTour } from "@/features/player/api";
import type { Depth } from "@/features/player/types";
import { loadFonts } from "@/features/video/fonts";
import { FRAME_HEIGHT, FRAME_WIDTH, type Scene, type Slot } from "@/features/video/layout";
import { buildStage } from "./stage";
import { SKY_HORIZON } from "./world";

type StageHook = {
  ready: boolean;
  totalMs: number;
  scenes: { kind: string; startMs: number; durationMs: number }[];
  slots: Slot[];
  frame: (tMs: number) => string;
};

declare global {
  interface Window {
    __stage?: {
      ready: boolean;
      totalMs: number;
      scenes: { kind: string; startMs: number; durationMs: number }[];
      slots: Slot[];
      frame: (tMs: number) => string;
    };
  }
}

const BG = `#${SKY_HORIZON.toString(16).padStart(6, "0")}`;

async function fetchScript(owner: string, repo: string): Promise<VideoScript> {
  const response = await fetch("/api/video-script", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ owner, repo }),
  });
  const body = (await response.json().catch(() => null)) as { script?: VideoScript; message?: string } | null;
  if (!response.ok || !body?.script) throw new Error(body?.message ?? "The video script could not be generated.");
  return body.script;
}

async function fetchDurations(owner: string, repo: string, depth: Depth): Promise<Record<string, number>> {
  try {
    const response = await fetch("/api/video-voice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ owner, repo, depth }),
    });
    const body = (await response.json().catch(() => null)) as { lines?: { key: string; durationMs: number }[] } | null;
    if (!response.ok || !body || !Array.isArray(body.lines)) return {};
    const durations: Record<string, number> = {};
    for (const line of body.lines) {
      if (typeof line?.key === "string" && typeof line?.durationMs === "number") durations[line.key] = line.durationMs;
    }
    return durations;
  } catch {
    return {};
  }
}

export function StageView({ owner, repo, depth, voice }: { owner: string; repo: string; depth: Depth; voice: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const previous = {
      htmlMargin: html.style.margin,
      htmlOverflow: html.style.overflow,
      bodyMargin: body.style.margin,
      bodyOverflow: body.style.overflow,
      bodyBackground: body.style.background,
    };
    html.style.margin = "0";
    html.style.overflow = "hidden";
    body.style.margin = "0";
    body.style.overflow = "hidden";
    body.style.background = BG;
    return () => {
      html.style.margin = previous.htmlMargin;
      html.style.overflow = previous.htmlOverflow;
      body.style.margin = previous.bodyMargin;
      body.style.overflow = previous.bodyOverflow;
      body.style.background = previous.bodyBackground;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const outCanvas = canvasRef.current;
      if (!outCanvas) return;
      try {
        const tour = await fetchTour(owner, repo);
        if (!tour) throw new Error("No tour yet for this repository.");
        const script = await fetchScript(owner, repo);
        const durations = voice ? await fetchDurations(owner, repo, depth) : {};
        if (cancelled) return;

        const fonts = await loadFonts();
        if (cancelled) return;

        const glCanvas = document.createElement("canvas");
        glCanvas.width = FRAME_WIDTH;
        glCanvas.height = FRAME_HEIGHT;
        const stage = await buildStage(
          glCanvas,
          outCanvas,
          { spec: tour.spec, code: tour.code, script, depth, durations: Object.keys(durations).length > 0 ? durations : undefined },
          fonts,
        );
        if (cancelled) {
          stage.dispose();
          return;
        }
        const scenes: Scene[] = stage.scenes;
        window.__stage = {
          ready: true,
          totalMs: stage.totalMs,
          scenes: scenes.map((scene) => ({ kind: scene.kind, startMs: scene.startMs, durationMs: scene.durationMs })),
          slots: stage.slots,
          frame: (tMs: number) => stage.frame(tMs),
        };
      } catch (caught) {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "The stage could not load.");
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [owner, repo, depth, voice]);

  return (
    <>
      <canvas
        ref={canvasRef}
        width={FRAME_WIDTH}
        height={FRAME_HEIGHT}
        style={{ position: "fixed", top: 0, left: 0, width: FRAME_WIDTH, height: FRAME_HEIGHT, display: "block", background: BG }}
      />
      {error ? (
        <div style={{ position: "fixed", top: 24, left: 24, color: "#e8ecf1", fontFamily: "sans-serif", fontSize: 20 }}>The stage could not load: {error}</div>
      ) : null}
    </>
  );
}
