import { DEPTHS, type Depth } from "./types";

export type SearchParams = Record<string, string | string[] | undefined>;

export type PlayerUrlState = {
  step: number | null;
  depth: Depth;
  autoplay: boolean;
  voice: boolean;
};

function single(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export function readUrlState(params: SearchParams): PlayerUrlState {
  const rawStep = single(params.step);
  const parsed = rawStep ? Number.parseInt(rawStep, 10) : Number.NaN;
  const rawDepth = single(params.depth);
  const depth = rawDepth && (DEPTHS as string[]).includes(rawDepth) ? (rawDepth as Depth) : "developer";
  return {
    step: Number.isFinite(parsed) && parsed > 0 ? parsed : null,
    depth,
    autoplay: single(params.autoplay) === "1",
    voice: single(params.voice) !== "0",
  };
}

export function clampStep(step: number | null, total: number): number {
  if (step === null) return 0;
  return Math.min(Math.max(step - 1, 0), Math.max(total - 1, 0));
}

export function buildSearch(state: { step: number; depth: Depth; voice: boolean; autoplay: boolean }): string {
  const params = new URLSearchParams();
  params.set("step", String(state.step));
  params.set("depth", state.depth);
  if (!state.voice) params.set("voice", "0");
  if (state.autoplay) params.set("autoplay", "1");
  return params.toString();
}
