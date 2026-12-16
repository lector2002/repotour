import type { VideoIcon, VideoScript } from "@/contracts";
import type { Depth } from "@/features/player/types";
import { orderParts, summaryNarration } from "@/features/video/layout";

export const MAX_TILES = 5;

export type Traveller = "envelope" | "doc";

export type PlanTile = { key: string; label: string; icon: VideoIcon; caption: string };

export type FlatPlan = {
  owner: string;
  repo: string;
  tagline: string;
  overview: string;
  recap: string;
  startFile: string | null;
  traveller: Traveller;
  tiles: PlanTile[];
};

export type PlanLine = { key: string; text: string };

const FALLBACK_CAPTION = "This part of the code helps the project work.";

export function pickCaption(caption: Partial<Record<Depth, string>>, depth: Depth): string {
  const value = caption[depth]?.trim();
  if (value) return value;
  return caption.developer?.trim() || caption.beginner?.trim() || caption.expert?.trim() || FALLBACK_CAPTION;
}

export function firstSentence(text: string): string {
  const trimmed = text.trim().replace(/\s+/g, " ");
  const match = /^(.+?[.!?])(\s|$)/.exec(trimmed);
  return match?.[1] ?? trimmed;
}

export function buildPlan(
  script: VideoScript,
  depth: Depth,
  meta: { owner: string; repo: string },
): FlatPlan {
  const partIds = new Set(script.parts.map((part) => part.moduleId));
  const stops = (script.flow?.stops ?? []).filter((stop) => partIds.has(stop.moduleId));
  const flow = script.flow && stops.length >= 2 ? { subject: script.flow.subject, stops } : null;
  const parts = orderParts(script.parts, flow).slice(0, MAX_TILES);

  const tiles = parts.map((part, index) => {
    const stop = flow?.stops.find((candidate) => candidate.moduleId === part.moduleId);
    return {
      key: `part-${index}`,
      label: part.label.trim(),
      icon: part.icon,
      caption: firstSentence(pickCaption((stop ?? part).caption, depth)),
    };
  });

  const count = tiles.length;
  const traveller: Traveller = script.story.actorIcon === "terminal" ? "doc" : "envelope";
  const thing = traveller === "doc" ? "page" : "envelope";
  const overview = flow
    ? `The ${thing} is ${flow.subject.trim()}: watch it go from start to finish.`
    : `Here are the main parts of ${meta.repo}, in order.`;
  const recap = `That is ${meta.repo} in ${count} ${count === 1 ? "part" : "parts"}, each with one job.`;

  return {
    owner: meta.owner,
    repo: meta.repo,
    tagline: firstSentence(pickCaption(script.tagline, depth)),
    overview,
    recap,
    startFile: script.startHere[0]?.file ?? null,
    traveller,
    tiles,
  };
}

export function planLines(plan: FlatPlan): PlanLine[] {
  const lines: PlanLine[] = [
    { key: "title", text: plan.tagline },
    { key: "story", text: plan.overview },
    ...plan.tiles.map((tile) => ({ key: tile.key, text: tile.caption })),
    { key: "recap", text: plan.recap },
    { key: "summary", text: summaryNarration(plan.startFile ?? undefined) },
  ];
  return lines.filter((line) => line.text.trim());
}
