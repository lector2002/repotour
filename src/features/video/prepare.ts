import type { LineRange, Module, ModuleEdge, TourSpec, TourStep } from "@/contracts";
import { languageForPath } from "@/features/player/languages";
import { NODE_HEIGHT, NODE_WIDTH, layoutModules } from "@/features/player/layout";
import type { Depth } from "@/features/player/types";
import { highlightFile } from "@/features/player/highlighter";
import { windowAround } from "./codeWindow";
import { buildTimeline, narrationForStep, type Timeline } from "./timeline";

export type CanvasToken = { content: string; color?: string; fontStyle?: number };

export type CodeLine = { number: number; tokens: CanvasToken[] };

export type PreparedCode = {
  path: string;
  windowStart: number;
  highlight: LineRange;
  lines: CodeLine[];
};

export type PreparedStep = {
  position: number;
  stepIndex: number;
  startMs: number;
  durationMs: number;
  title: string;
  moduleName: string;
  narration: string;
  moduleId: string;
  edge: { from: string; to: string } | null;
  code: PreparedCode | null;
  focus: { x: number; y: number; scale: number };
};

export type PreparedModule = {
  id: string;
  name: string;
  fileCount: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type PreparedTour = {
  owner: string;
  repo: string;
  sha: string;
  title: string;
  overview: string;
  depth: Depth;
  modules: PreparedModule[];
  edges: ModuleEdge[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  overviewCamera: { x: number; y: number; scale: number };
  steps: PreparedStep[];
  timeline: Timeline;
};

const MAP_FOCUS_FILL = 0.4;

function firstSentence(text: string): string {
  const trimmed = text.trim();
  const match = trimmed.match(/^.*?[.!?](?=\s|$)/);
  return match ? match[0] : trimmed;
}

function focusFor(module: PreparedModule | undefined, mapWidth: number): { x: number; y: number; scale: number } {
  if (!module) return { x: 0, y: 0, scale: 1 };
  const scale = Math.min(1.6, Math.max(0.5, (mapWidth * MAP_FOCUS_FILL) / module.width));
  return { x: module.x + module.width / 2, y: module.y + module.height / 2, scale };
}

function boundsOf(modules: PreparedModule[]) {
  if (modules.length === 0) return { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const module of modules) {
    minX = Math.min(minX, module.x);
    minY = Math.min(minY, module.y);
    maxX = Math.max(maxX, module.x + module.width);
    maxY = Math.max(maxY, module.y + module.height);
  }
  return { minX, minY, maxX, maxY };
}

function overviewCameraFor(modules: PreparedModule[], mapWidth: number, mapHeight: number) {
  const bounds = boundsOf(modules);
  const spanX = Math.max(bounds.maxX - bounds.minX, 1);
  const spanY = Math.max(bounds.maxY - bounds.minY, 1);
  const scale = Math.min((mapWidth * 0.86) / spanX, (mapHeight * 0.82) / spanY);
  return {
    x: (bounds.minX + bounds.maxX) / 2,
    y: (bounds.minY + bounds.maxY) / 2,
    scale: Math.min(1.4, Math.max(0.18, scale)),
  };
}

async function prepareCode(step: TourStep, code: Record<string, string>): Promise<PreparedCode | null> {
  const source = code[step.file];
  if (!source) return null;
  const fileLines = source.split("\n");
  const { start, end } = windowAround(step.lines, fileLines.length);
  const windowText = fileLines.slice(start - 1, end).join("\n");
  const lang = languageForPath(step.file);
  const tokens = await highlightFile(`${step.file}:${start}-${end}:${windowText.length}`, windowText, lang);
  const lines: CodeLine[] = windowText.split("\n").map((text, index) => {
    const rowTokens = tokens[index] ?? [{ content: text, offset: 0 }];
    return {
      number: start + index,
      tokens: rowTokens.map((token) => ({ content: token.content, color: token.color, fontStyle: token.fontStyle })),
    };
  });
  return { path: step.file, windowStart: start, highlight: step.lines, lines };
}

function preparedModules(modules: Module[], edges: ModuleEdge[]): PreparedModule[] {
  const positions = layoutModules(modules, edges);
  return modules.map((module) => {
    const position = positions.get(module.id) ?? { x: 0, y: 0 };
    return {
      id: module.id,
      name: module.name,
      fileCount: module.files.length,
      x: position.x,
      y: position.y,
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
    };
  });
}

export async function prepareTour(
  spec: TourSpec,
  code: Record<string, string>,
  depth: Depth,
  map: { width: number; height: number },
): Promise<PreparedTour> {
  const timeline = buildTimeline(spec, depth);
  const modules = preparedModules(spec.modules, spec.moduleEdges);
  const byId = new Map(modules.map((module) => [module.id, module]));
  const moduleName = new Map(spec.modules.map((module) => [module.id, module.name]));

  const steps: PreparedStep[] = [];
  for (const segment of timeline.segments) {
    if (segment.kind !== "step") continue;
    const step = spec.steps[segment.stepIndex];
    if (!step) continue;
    steps.push({
      position: segment.position,
      stepIndex: segment.stepIndex,
      startMs: segment.startMs,
      durationMs: segment.durationMs,
      title: step.title,
      moduleName: moduleName.get(step.moduleId) ?? step.moduleId,
      narration: narrationForStep(step, depth),
      moduleId: step.moduleId,
      edge: step.edge ?? null,
      code: await prepareCode(step, code),
      focus: focusFor(byId.get(step.moduleId), map.width),
    });
  }

  return {
    owner: spec.meta.owner,
    repo: spec.meta.repo,
    sha: spec.meta.sha,
    title: `${spec.meta.owner}/${spec.meta.repo}`,
    overview: firstSentence(spec.overview),
    depth,
    modules,
    edges: spec.moduleEdges,
    bounds: boundsOf(modules),
    overviewCamera: overviewCameraFor(modules, map.width, map.height),
    steps,
    timeline,
  };
}
