import type { Slot } from "@/features/video/layout";
import type { FlatPlan } from "./plan";

export type FlatSceneKind = "title" | "overview" | "tile" | "recap" | "end";

export type FlatScene = { kind: FlatSceneKind; key: string; tile: number; startMs: number; durationMs: number };

export type FlatTimeline = { scenes: FlatScene[]; slots: Slot[]; totalMs: number };

export const VOICE_LEAD_MS = 400;
export const VOICE_TAIL_MS = 800;
export const MIN_TOTAL_MS = 60_000;
export const MAX_TOTAL_MS = 90_000;
export const TRAVEL_PER_TILE_MS = 1400;

const BASE_MS: Record<FlatSceneKind, number> = {
  title: 6000,
  overview: 9000,
  tile: 8000,
  recap: 6500,
  end: 6500,
};

type Draft = { kind: FlatSceneKind; key: string; tile: number; ms: number; floor: number; spoken: boolean };

export function buildFlatTimeline(plan: FlatPlan, durations: Record<string, number> = {}): FlatTimeline {
  const voiceMs = (key: string) => (durations[key] ?? 0) > 0 ? durations[key]! : 0;
  const draft = (kind: FlatSceneKind, key: string, tile = -1, base = BASE_MS[kind]): Draft => {
    const audio = voiceMs(key);
    const floor = audio > 0 ? VOICE_LEAD_MS + audio + VOICE_TAIL_MS : 0;
    return { kind, key, tile, ms: Math.max(base, floor), floor, spoken: audio > 0 };
  };

  const travelMs = plan.tiles.length * TRAVEL_PER_TILE_MS + 2500;
  const drafts: Draft[] = [
    draft("title", "title"),
    draft("overview", "story", -1, Math.max(BASE_MS.overview, travelMs)),
    ...plan.tiles.map((tile, index) => draft("tile", tile.key, index)),
    draft("recap", "recap"),
    draft("end", "summary"),
  ];

  let total = drafts.reduce((sum, entry) => sum + entry.ms, 0);
  const tileDrafts = drafts.filter((entry) => entry.kind === "tile");
  if (total < MIN_TOTAL_MS) {
    const growers = tileDrafts.length > 0 ? tileDrafts : drafts.filter((entry) => entry.kind === "overview");
    const extra = (MIN_TOTAL_MS - total) / growers.length;
    for (const entry of growers) entry.ms += extra;
  } else if (total > MAX_TOTAL_MS) {
    const room = drafts.reduce((sum, entry) => sum + Math.max(entry.ms - Math.max(entry.floor, 3000), 0), 0);
    const cut = Math.min(total - MAX_TOTAL_MS, room);
    if (room > 0) {
      for (const entry of drafts) entry.ms -= (Math.max(entry.ms - Math.max(entry.floor, 3000), 0) / room) * cut;
    }
  }

  const scenes: FlatScene[] = [];
  const slots: Slot[] = [];
  let cursor = 0;
  for (const entry of drafts) {
    const durationMs = Math.round(entry.ms);
    scenes.push({ kind: entry.kind, key: entry.key, tile: entry.tile, startMs: cursor, durationMs });
    const lead = entry.spoken ? VOICE_LEAD_MS : 0;
    slots.push({ key: entry.key, startMs: cursor + lead, durationMs: durationMs - lead, spoken: entry.spoken });
    cursor += durationMs;
  }
  total = cursor;
  return { scenes, slots, totalMs: total };
}

export function sceneAt(scenes: FlatScene[], timeMs: number): number {
  for (let index = 0; index < scenes.length; index += 1) {
    const scene = scenes[index]!;
    if (timeMs < scene.startMs + scene.durationMs) return index;
  }
  return Math.max(scenes.length - 1, 0);
}
