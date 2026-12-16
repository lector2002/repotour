import type { FlatScene, FlatTimeline } from "./timeline";
import { sceneAt } from "./timeline";

export type TileState = { lit: number; focus: number; dim: number };

export type Frame = {
  scene: FlatScene;
  index: number;
  localMs: number;
  rowAlpha: number;
  titleAlpha: number;
  endAlpha: number;
  captionAlpha: number;
  veil: number;
  tiles: TileState[];
  traveller: { position: number; alpha: number };
};

const FOCUS_MS = 700;

export function ease(t: number): number {
  const x = Math.min(Math.max(t, 0), 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

const ramp = (value: number, from: number, length: number) => Math.min(Math.max((value - from) / length, 0), 1);

function overviewTravel(localMs: number, durationMs: number, count: number): number {
  const t = ease(ramp(localMs, durationMs * 0.12, durationMs * 0.7));
  return t * Math.max(count - 1, 0);
}

export function frameAt(timeline: FlatTimeline, tileCount: number, tMs: number): Frame {
  const time = Math.min(Math.max(tMs, 0), timeline.totalMs);
  const index = sceneAt(timeline.scenes, time);
  const scene = timeline.scenes[index]!;
  const localMs = Math.min(Math.max(time - scene.startMs, 0), scene.durationMs);
  const fadeOutIn = (ms: number) => 1 - ramp(localMs, scene.durationMs - ms, ms);
  const tiles: TileState[] = Array.from({ length: tileCount }, () => ({ lit: 0, focus: 0, dim: 0 }));
  const last = Math.max(tileCount - 1, 0);
  let rowAlpha = 1;
  let titleAlpha = 0;
  let endAlpha = 0;
  let captionAlpha = ramp(localMs, 0, 350) * fadeOutIn(250);
  let traveller = { position: 0, alpha: 0 };

  if (scene.kind === "title") {
    rowAlpha = 0;
    captionAlpha = 0;
    titleAlpha = ramp(localMs, 0, 400) * fadeOutIn(400);
  } else if (scene.kind === "overview") {
    rowAlpha = ease(ramp(localMs, 0, 600));
    const position = overviewTravel(localMs, scene.durationMs, tileCount);
    const alpha = ramp(localMs, scene.durationMs * 0.06, 400) * fadeOutIn(450);
    traveller = { position, alpha };
    tiles.forEach((tile, tileIndex) => {
      tile.lit = Math.max(0, 1 - Math.abs(position - tileIndex) * 1.5) * alpha;
    });
  } else if (scene.kind === "tile") {
    const k = scene.tile;
    const r = ease(ramp(localMs, 0, FOCUS_MS));
    tiles.forEach((tile, tileIndex) => {
      if (tileIndex === k) {
        tile.lit = r;
        tile.focus = r;
        tile.dim = k === 0 ? 0 : 1 - r;
      } else if (k > 0 && tileIndex === k - 1) {
        tile.lit = 1 - r;
        tile.focus = 1 - r;
        tile.dim = r;
      } else {
        tile.dim = k === 0 ? r : 1;
      }
    });
    const travel = ease(ramp(localMs, 0, 900));
    traveller =
      k === 0
        ? { position: 0, alpha: ramp(localMs, 0, 400) }
        : { position: k - 1 + travel, alpha: 1 };
  } else if (scene.kind === "recap") {
    const r = ease(ramp(localMs, 0, FOCUS_MS));
    tiles.forEach((tile, tileIndex) => {
      const wasFocused = tileIndex === last;
      tile.lit = wasFocused ? 1 : r;
      tile.focus = wasFocused ? 1 - r : 0;
      tile.dim = wasFocused ? 0 : 1 - r;
    });
    traveller = { position: last, alpha: 1 };
  } else {
    rowAlpha = 1 - ease(ramp(localMs, 0, 500));
    tiles.forEach((tile) => {
      tile.lit = 1;
    });
    traveller = { position: last, alpha: 1 };
    captionAlpha = 0;
    endAlpha = ramp(localMs, 350, 500);
  }

  const veil = Math.max(1 - ramp(time, 0, 300), 1 - ramp(timeline.totalMs - time, 0, 400));
  return { scene, index, localMs, rowAlpha, titleAlpha, endAlpha, captionAlpha, veil, tiles, traveller };
}
