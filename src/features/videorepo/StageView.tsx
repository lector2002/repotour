"use client";

import { useEffect, useRef, useState } from "react";
import type { SimpleSceneRecord } from "@/contracts";
import { loadFonts } from "@/features/video/fonts";
import { FRAME_HEIGHT, FRAME_WIDTH } from "@/features/video/layout";
import { kindLook } from "@/features/simpleworld/kinds";
import { createSimpleWorld, WORLD_EASE_SECONDS, type SimpleWorldHandle } from "@/features/simpleworld/world";
import { ballLabel, cameraFrame, layoutScene } from "@/features/simpleworld/layout";
import { buildTimeline, beatAt, stepStateAt, TRAVEL_MS } from "./timeline";
import {
  BAND_TOP,
  CARD_ACCENT,
  CARD_TEXT,
  bandLayout,
  creditLine,
  ctxMeasure,
  drawBadge,
  drawBallPill,
  drawBand,
  drawCard,
  drawName,
  followLine,
  kindWordFor,
  pillBox,
  placeBadges,
  placeNames,
  type Measure,
} from "./overlay";

type Stage = {
  ready: boolean;
  totalMs: number;
  scenes: { kind: string; step: number; startMs: number; durationMs: number }[];
  frame: (tMs: number) => string;
};

declare global {
  interface Window {
    __stage?: Stage;
  }
}

const BG = "#0a0c10";

function easeCamera(k: number, travelMs: number): number {
  const elapsed = Math.min(Math.max(k, 0), 1) * travelMs;
  return 1 - Math.exp(-(elapsed / 1000) / WORLD_EASE_SECONDS);
}

export function StageView({ record }: { record: SimpleSceneRecord }) {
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
    let disposed = false;
    const run = async () => {
      const outCanvas = canvasRef.current;
      if (!outCanvas) return;
      try {
        const fonts = await loadFonts();
        if (disposed) return;
        const timeline = buildTimeline(record);
        const layout = layoutScene(record.scene);
        const ctx = outCanvas.getContext("2d");
        if (!ctx) throw new Error("Canvas 2D is not available.");
        const measure = ctxMeasure(ctx);

        const glCanvas = document.createElement("canvas");
        glCanvas.width = FRAME_WIDTH;
        glCanvas.height = BAND_TOP;
        const world = createSimpleWorld(glCanvas, record.scene, {
          pixelRatio: 1,
          preserveDrawingBuffer: true,
          width: FRAME_WIDTH,
          height: BAND_TOP,
        });
        if (disposed) {
          world.dispose();
          return;
        }

        const frame = (tMs: number): string => {
          const beat = beatAt(timeline.beats, tMs);
          if (beat.kind === "open") {
            drawCard(
              ctx,
              [
                { text: `${record.owner}/${record.repo}`, px: 108, color: CARD_TEXT, weight: 700 },
                { text: record.scene.title, px: 60, color: "#b6c2d0", weight: 500 },
                { text: followLine(record), px: 52, color: CARD_ACCENT, weight: 600 },
              ],
              fonts.sans,
              fonts.mono,
            );
            return outCanvas.toDataURL("image/jpeg", 0.92);
          }
          if (beat.kind === "end") {
            drawCard(
              ctx,
              [
                { text: `${record.owner}/${record.repo}`, px: 108, color: CARD_TEXT, weight: 700 },
                { text: "Open the full tour on RepoTour", px: 60, color: CARD_ACCENT, weight: 600 },
                { text: creditLine(record), px: 40, color: "#b6c2d0", weight: 500 },
              ],
              fonts.sans,
              fonts.mono,
            );
            return outCanvas.toDataURL("image/jpeg", 0.92);
          }

          const state = stepStateAt(timeline.beats, tMs);
          const stepIndex = state.step;
          const step = record.scene.steps[stepIndex]!;
          const band = bandLayout(measure, step.say);
          const prevFrame = cameraFrame(layout, stepIndex - 1, 15.5);
          const nextFrame = cameraFrame(layout, stepIndex, 15.5);
          const eased = easeCamera(state.t, TRAVEL_MS);
          const centerX = prevFrame.centerX + (nextFrame.centerX - prevFrame.centerX) * eased;
          const width = prevFrame.width + (nextFrame.width - prevFrame.width) * eased;
          world.show(stepIndex, state.t, { centerX, width });

          ctx.fillStyle = BG;
          ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
          ctx.drawImage(world.canvas(), 0, 0);
          drawBand(ctx, band, stepIndex, record.scene.steps.length, fonts.sans, fonts.mono);
          drawOverlays(measure, ctx, world, record, stepIndex, fonts.sans);
          return outCanvas.toDataURL("image/jpeg", 0.92);
        };

        frame(0);
        window.__stage = { ready: true, totalMs: timeline.totalMs, scenes: timeline.beats, frame };
      } catch (caught) {
        if (!disposed) setError(caught instanceof Error ? caught.message : "The stage could not load.");
      }
    };
    void run();
    return () => {
      disposed = true;
    };
  }, [record]);

  return (
    <>
      <canvas
        ref={canvasRef}
        width={FRAME_WIDTH}
        height={FRAME_HEIGHT}
        style={{ position: "fixed", top: 0, left: 0, width: FRAME_WIDTH, height: FRAME_HEIGHT, display: "block", background: BG }}
      />
      {error ? (
        <div style={{ position: "fixed", top: 24, left: 24, color: "#e8ecf1", fontFamily: "sans-serif", fontSize: 20 }}>
          The stage could not load: {error}
        </div>
      ) : null}
    </>
  );
}

function drawOverlays(
  measure: Measure,
  ctx: CanvasRenderingContext2D,
  world: SimpleWorldHandle,
  record: SimpleSceneRecord,
  stepIndex: number,
  font: string,
): void {
  const scene = record.scene;
  const step = scene.steps[stepIndex]!;
  const labels = world.labels();
  const badges = world.badges();

  for (const name of placeNames(measure, scene.stations, labels, step.station, font, BAND_TOP)) {
    if (!name.visible) continue;
    const station = scene.stations.find((entry) => entry.id === name.id)!;
    const look = kindLook(station.kind);
    drawName(ctx, name.box, station.name, kindWordFor(station.name, station.kind), look.color, name.active, font);
  }
  for (const badge of placeBadges(badges, BAND_TOP)) {
    if (!badge.visible) continue;
    const station = scene.stations.find((entry) => entry.id === badge.id)!;
    const look = kindLook(station.kind);
    drawBadge(ctx, badge.cx, badge.cy, look.figure, look.color, station.id === step.station);
  }
  const pill = world.ballPos();
  const text = ballLabel(scene, stepIndex);
  drawBallPill(ctx, pillBox(measure, text, pill.x, pill.y, font, BAND_TOP), text, font);
}
