import type { ActorIcon, TourSpec, VideoScript } from "@/contracts";
import { providerLabel } from "@/features/nexus/provider";
import { languageForPath } from "@/features/player/languages";
import { highlightFile } from "@/features/player/highlighter";
import type { Depth } from "@/features/player/types";
import {
  buildTimeline,
  codeWindow,
  gridFor,
  MAX_FLOW_STOPS,
  orderParts,
  type CardBox,
  type Scene,
  type Slot,
} from "@/features/video/layout";

export { FRAME_WIDTH, FRAME_HEIGHT } from "@/features/video/layout";

export type CanvasToken = { content: string; color?: string; fontStyle?: number };

export type CodeLine = { number: number; tokens: CanvasToken[]; focus: boolean };

export type PreparedCode = {
  path: string;
  lines: CodeLine[];
  focusLine: number;
  stepStart: number;
  stepEnd: number;
};

export type PreparedStep = {
  moduleId: string;
  file: string;
  title: string;
  callout: string;
  code: PreparedCode | null;
  caption: Record<Depth, string>;
};

export type PreparedPart = {
  moduleId: string;
  label: string;
  icon: string;
  caption: Record<Depth, string>;
};

export type PreparedStory = {
  actor: string;
  actorIcon: ActorIcon;
  input: string;
  output: string;
  caption: Record<Depth, string>;
};

export type PreparedTour = {
  owner: string;
  repo: string;
  fileCount: number;
  tagline: Record<Depth, string>;
  story: PreparedStory;
  depth: Depth;
  parts: PreparedPart[];
  grid: CardBox[];
  flow: { subject: string; stops: { moduleId: string; caption: Record<Depth, string> }[] } | null;
  steps: PreparedStep[];
  startHere: { file: string; why: string }[];
  timeline: { scenes: Scene[]; totalMs: number; slots: Slot[] };
  credit: string;
};

const FALLBACK_CAPTION: Record<Depth, string> = {
  beginner: "This part of the code helps the project work.",
  developer: "This part of the code helps the project work.",
  expert: "This part of the code helps the project work.",
};

export function captionAtDepth(caption: Record<Depth, string>, depth: Depth): string {
  const value = caption[depth];
  if (value && value.trim()) return value;
  return caption.developer || caption.beginner || caption.expert || FALLBACK_CAPTION[depth]!;
}

async function prepareCode(
  file: string,
  lines: [number, number],
  focusLine: number,
  code: Record<string, string>,
): Promise<PreparedCode | null> {
  const source = code[file] ?? "";
  if (!source.trim()) return null;

  const fileLines = source.split("\n");
  const start = Math.min(Math.max(lines[0], 1), fileLines.length);
  const end = Math.max(start, Math.min(lines[1], fileLines.length));
  const focus = Math.min(Math.max(Math.round(focusLine) || start, start), end);
  const [windowStart, windowEnd] = codeWindow(focus, [start, end]);
  const windowText = fileLines.slice(windowStart - 1, windowEnd).join("\n");
  const lang = languageForPath(file);
  const tokens = await highlightFile(`${file}:${windowStart}-${windowEnd}`, windowText, lang);
  const codeLines: CodeLine[] = windowText.split("\n").map((text, index) => {
    const rowTokens = tokens[index] ?? [{ content: text, offset: 0 }];
    const number = windowStart + index;
    return {
      number,
      focus: number === focus,
      tokens: rowTokens.map((token) => ({ content: token.content, color: token.color, fontStyle: token.fontStyle })),
    };
  });
  return { path: file, lines: codeLines, focusLine: focus, stepStart: start, stepEnd: end };
}

function moduleForFile(spec: TourSpec, file: string): string {
  return spec.modules.find((module) => module.files.includes(file))?.id ?? spec.modules[0]?.id ?? "";
}

export async function prepareTour(
  spec: TourSpec,
  code: Record<string, string>,
  script: VideoScript,
  depth: Depth,
  durations?: Record<string, number>,
): Promise<PreparedTour> {
  const byId = new Set(spec.modules.map((module) => module.id));

  const rawParts = script.parts
    .filter((part) => byId.has(part.moduleId))
    .map((part) => ({
      moduleId: part.moduleId,
      label: part.label,
      icon: part.icon,
      caption: part.caption as Record<Depth, string>,
    }));

  const stops =
    script.flow?.stops
      .filter((stop) => rawParts.some((part) => part.moduleId === stop.moduleId))
      .map((stop) => ({ moduleId: stop.moduleId, caption: stop.caption as Record<Depth, string> })) ?? [];
  const flow = stops.length >= 2 && script.flow ? { subject: script.flow.subject, stops } : null;

  const parts = orderParts(rawParts, flow);

  const timeline = buildTimeline({
    tagline: script.tagline,
    flow,
    partCount: parts.length,
    stepCount: script.steps.length,
    durations,
  });

  const keptParts = parts.slice(0, timeline.partCount);
  const keptStops = flow ? flow.stops.slice(0, MAX_FLOW_STOPS) : null;
  const keptFlow = flow && keptStops && keptStops.length >= 2 ? { subject: flow.subject, stops: keptStops } : null;
  const steps: PreparedStep[] = [];
  for (const scriptStep of script.steps.slice(0, timeline.stepCount)) {
    steps.push({
      moduleId: moduleForFile(spec, scriptStep.file),
      file: scriptStep.file,
      title: scriptStep.title,
      callout: scriptStep.callout,
      code: await prepareCode(scriptStep.file, scriptStep.lines, scriptStep.focusLine, code),
      caption: scriptStep.caption as Record<Depth, string>,
    });
  }

  const totalMs = timeline.scenes.reduce((sum, scene) => sum + scene.durationMs, 0);

  return {
    owner: spec.meta.owner,
    repo: spec.meta.repo,
    fileCount: spec.meta.fileCount,
    tagline: script.tagline as Record<Depth, string>,
    story: {
      actor: script.story.actor,
      actorIcon: script.story.actorIcon,
      input: script.story.input,
      output: script.story.output,
      caption: script.story.caption as Record<Depth, string>,
    },
    depth,
    parts: keptParts,
    grid: gridFor(keptParts.length),
    flow: keptFlow,
    steps,
    startHere: script.startHere,
    timeline: { scenes: timeline.scenes, totalMs, slots: timeline.slots },
    credit: script.provider
      ? `Made with RepoTour, written by ${providerLabel(script)}`
      : "Made with RepoTour, routed by Fireworks Nexus",
  };
}
