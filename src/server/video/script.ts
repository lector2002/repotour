import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import {
  videoScriptReplySchema,
  videoScriptSchema,
  type Captions,
  type SourceFile,
  type TourSpec,
  type VideoIcon,
  type VideoScript,
  type VideoScriptReply,
  type VideoStory,
} from "@/contracts";
import { isSourcePath } from "@/server/ingest/classify";
import { cacheDir } from "@/server/ingest";
import { callJson } from "@/server/nexus/client";

export const VIDEO_SCRIPT_VERSION = 5;

export const videoScriptRequestSchema = z.object({
  owner: z.string().min(1).max(120),
  repo: z.string().min(1).max(120),
});

const MAX_CAPTION_WORDS = 15;
const MAX_LABEL_KEEP_WORDS = 4;
const MAX_SUBJECT_WORDS = 4;
const MAX_WHY_WIDTH = 1500;
const WHY_FONT_SIZE = 44;
const WHY_CHAR_RATIO = 0.55;
const MAX_TITLE_WORDS = 6;
const MIN_STEP_LINES = 4;
const MAX_STEP_LINES = 8;
const MAX_PARTS = 5;
const MAX_STEPS = 4;
const MAX_EXCERPT_LINES = 40;
const MAX_OUTLINE_FILES = 12;
const MAX_ACTOR_WORDS = 3;
const MAX_STORY_WORDS = 6;
const MAX_CALLOUT_WORDS = 5;

const SYSTEM = [
  "You write the script for a short captioned explainer video about a codebase, for a non-developer watching on a phone with the sound off.",
  "Answer with JSON only, no prose.",
  "Use only module ids and file paths that appear in the input.",
].join(" ");

const DEFINITION_PATTERNS: RegExp[] = [
  /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*[A-Za-z_$][\w$]*\s*[<(]/,
  /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?(?:public\s+|protected\s+|private\s+)?(?:static\s+|final\s+)*(?:class|struct|enum|interface|trait|impl|module)\s+[A-Za-z_$]/,
  /^\s*(?:export\s+)?(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*(?::[^=]+)?=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/,
  /^\s*(?:[A-Za-z_$][\w$]*\.)+[A-Za-z_$][\w$]*\s*=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/,
  /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:unsafe\s+)?fn\s+[A-Za-z_]/,
  /^\s*(?:async\s+)?def\s+[A-Za-z_]/,
  /^\s*func\s+(?:\([^)]*\)\s*)?[A-Za-z_]/,
  /^\s*(?:static\s+)?(?:async\s+)?(?:get\s+|set\s+)?(?!if\b|for\b|while\b|switch\b|catch\b|else\b|return\b|function\b)[A-Za-z_$][\w$]*\s*\([^)]*\)\s*(?::\s*[^{]+)?\{\s*$/,
  /^\s*(?:public|protected|private)\s+(?:static\s+)?(?:final\s+)?[\w<>[\],\s]+\s+[A-Za-z_]\w*\s*\([^)]*\)\s*\{/,
];

export function cutWords(text: string, max: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.slice(0, max).join(" ");
}

export function repairLabel(label: string, moduleName: string, moduleId: string): string {
  const words = label.trim().split(/\s+/).filter(Boolean);
  if (words.length > 0 && words.length <= MAX_LABEL_KEEP_WORDS) return words.join(" ");
  return moduleName.trim() || moduleId;
}

export function fitWhy(text: string): string {
  const line = text.trim().split(/\s+/).filter(Boolean).join(" ");
  const maxChars = Math.floor(MAX_WHY_WIDTH / (WHY_FONT_SIZE * WHY_CHAR_RATIO));
  if (line.length <= maxChars) return line;
  let clipped = line.slice(0, maxChars - 1);
  const space = clipped.lastIndexOf(" ");
  if (space > maxChars * 0.6) clipped = clipped.slice(0, space);
  return `${clipped.trimEnd()}…`;
}

function firstSentence(text: string): string {
  const trimmed = text.trim();
  const match = trimmed.match(/^.*?[.!?](?=\s|$)/);
  return (match ? match[0] : trimmed).trim();
}

function plainCaptions(text: string): Captions {
  return { beginner: text, developer: text, expert: text };
}

function isSourceModule(module: { id: string; name: string }): boolean {
  return (
    !module.id.startsWith("tests-") &&
    !module.id.startsWith("examples-docs-") &&
    !module.name.startsWith("Tests") &&
    !module.name.startsWith("Examples")
  );
}

export function sourceModules(spec: TourSpec) {
  return spec.modules.filter((module) => isSourceModule(module));
}

function repairedCaptions(captions: Captions): Captions | null {
  const first = [captions.beginner, captions.developer, captions.expert].find((value) => value.trim().length > 0);
  if (!first) return null;
  const base = cutWords(first, MAX_CAPTION_WORDS);
  const pick = (value: string) => (value.trim() ? cutWords(value, MAX_CAPTION_WORDS) : base);
  return { beginner: pick(captions.beginner), developer: pick(captions.developer), expert: pick(captions.expert) };
}

function iconForModule(name: string): VideoIcon {
  const lower = name.toLowerCase();
  if (/(entry|index|main)/.test(lower)) return "door";
  if (/(app|core)/.test(lower)) return "gear";
  if (/rout/.test(lower)) return "route";
  if (/(request|input)/.test(lower)) return "inbox";
  if (/(response|output)/.test(lower)) return "outbox";
  if (/(view|render|template)/.test(lower)) return "eye";
  if (/(util|helper)/.test(lower)) return "wrench";
  if (/(cli|command)/.test(lower)) return "terminal";
  return "box";
}

function fileMap(files: SourceFile[]): Map<string, SourceFile> {
  return new Map(files.map((file) => [file.path, file]));
}

function lineCount(file: SourceFile): number {
  return Math.max(1, file.content.split("\n").length);
}

export function normalizeStepLines(
  lines: [number, number],
  total: number,
): [number, number] {
  const last = Math.max(total, 1);
  let start = Math.min(Math.max(Math.round(lines[0]) || 1, 1), last);
  let end = Math.min(Math.max(Math.round(lines[1]) || start, start), last);
  if (end - start + 1 > MAX_STEP_LINES) end = start + MAX_STEP_LINES - 1;
  while (end - start + 1 < MIN_STEP_LINES && end < last) end += 1;
  while (end - start + 1 < MIN_STEP_LINES && start > 1) start -= 1;
  return [start, end];
}

export function clampFocusLine(focusLine: number, lines: [number, number]): number {
  const value = Math.round(focusLine) || lines[0];
  return Math.min(Math.max(value, lines[0]), lines[1]);
}

export function repairStory(raw: VideoStory | undefined, tagline: Captions): VideoStory {
  const fallback: VideoStory = {
    actor: "Someone",
    actorIcon: "person",
    input: "uses it",
    output: "gets a result",
    caption: tagline,
  };
  if (!raw) return fallback;
  const caption = repairedCaptions(raw.caption) ?? tagline;
  const actor = cutWords(raw.actor ?? "", MAX_ACTOR_WORDS) || fallback.actor;
  const input = cutWords(raw.input ?? "", MAX_STORY_WORDS) || fallback.input;
  const output = cutWords(raw.output ?? "", MAX_STORY_WORDS) || fallback.output;
  const actorIcon = ["person", "phone", "terminal", "laptop"].includes(raw.actorIcon)
    ? raw.actorIcon
    : fallback.actorIcon;
  return { actor, actorIcon, input, output, caption };
}

function isDocFile(file: string): boolean {
  const lower = file.toLowerCase();
  const name = lower.split("/").pop() ?? lower;
  if (name.startsWith("readme")) return true;
  if (/\.(md|mdx|txt|rst)$/.test(name)) return true;
  const segments = lower.split("/").slice(0, -1);
  return segments.some((segment) => segment === "docs" || segment === "doc" || segment === "documentation");
}

export function repairVideoScript(raw: VideoScriptReply, spec: TourSpec, files: SourceFile[]): VideoScriptReply {
  const sourceIds = new Set(sourceModules(spec).map((module) => module.id));
  const byPath = fileMap(files);

  const tagline =
    repairedCaptions(raw.tagline) ??
    plainCaptions(cutWords(firstSentence(spec.overview), MAX_CAPTION_WORDS) || `${spec.meta.repo}, explained in one video.`);
  const story = repairStory(raw.story, tagline);

  const stops: { moduleId: string; caption: Captions }[] = [];
  const stopOrder: string[] = [];
  if (raw.flow) {
    for (const stop of raw.flow.stops) {
      if (stopOrder.includes(stop.moduleId)) continue;
      if (!sourceIds.has(stop.moduleId)) continue;
      stopOrder.push(stop.moduleId);
    }
  }

  const orderedParts = [...raw.parts].sort((a, b) => {
    const indexA = stopOrder.indexOf(a.moduleId);
    const indexB = stopOrder.indexOf(b.moduleId);
    return (indexA < 0 ? Number.MAX_SAFE_INTEGER : indexA) - (indexB < 0 ? Number.MAX_SAFE_INTEGER : indexB);
  });

  const parts: VideoScriptReply["parts"] = [];
  const keptIds = new Set<string>();
  for (const part of orderedParts) {
    if (parts.length >= MAX_PARTS) break;
    if (keptIds.has(part.moduleId) || !sourceIds.has(part.moduleId)) continue;
    const caption = repairedCaptions(part.caption);
    if (!caption) continue;
    keptIds.add(part.moduleId);
    const moduleName = spec.modules.find((module) => module.id === part.moduleId)?.name ?? part.moduleId;
    parts.push({ moduleId: part.moduleId, label: repairLabel(part.label, moduleName, part.moduleId), icon: part.icon, caption });
  }

  if (raw.flow) {
    for (const stop of raw.flow.stops) {
      if (!keptIds.has(stop.moduleId)) continue;
      if (stops.some((entry) => entry.moduleId === stop.moduleId)) continue;
      const part = parts.find((entry) => entry.moduleId === stop.moduleId);
      if (!part) continue;
      stops.push({ moduleId: stop.moduleId, caption: repairedCaptions(stop.caption) ?? part.caption });
    }
  }
  const flow =
    raw.flow && stops.length >= 2
      ? { subject: cutWords(raw.flow.subject, MAX_SUBJECT_WORDS) || "the main flow", stops }
      : null;

  const steps: VideoScriptReply["steps"] = [];
  const seenRanges = new Set<string>();
  for (const candidate of raw.steps) {
    if (steps.length >= MAX_STEPS) break;
    const file = byPath.get(candidate.file);
    if (!file || !file.content.trim()) continue;
    const caption = repairedCaptions(candidate.caption);
    if (!caption) continue;
    const lines = normalizeStepLines(candidate.lines, lineCount(file));
    const key = `${candidate.file}:${lines[0]}:${lines[1]}`;
    if (seenRanges.has(key)) continue;
    seenRanges.add(key);
    const fileLines = file.content.split("\n");
    const firstNonBlank =
      lines[0] +
      Math.max(
        fileLines.slice(lines[0] - 1, lines[1]).findIndex((text) => text.trim().length > 0),
        0,
      );
    const focusLine = clampFocusLine(
      Number.isFinite(candidate.focusLine) && candidate.focusLine > 0 ? candidate.focusLine : firstNonBlank,
      lines,
    );
    const callout = cutWords(candidate.callout ?? "", MAX_CALLOUT_WORDS) || cutWords(candidate.title, MAX_CALLOUT_WORDS) || "what this does";
    steps.push({
      file: candidate.file,
      lines,
      title: cutWords(candidate.title, MAX_TITLE_WORDS) || cutWords(file.path.split("/").pop() ?? "Code", MAX_TITLE_WORDS),
      focusLine,
      callout,
      caption,
    });
  }

  const startHere: VideoScriptReply["startHere"] = [];
  const seenFiles = new Set<string>();
  const pushStart = (file: string, why: string) => {
    if (startHere.length >= 3 || seenFiles.has(file) || !byPath.has(file)) return;
    if (isDocFile(file)) {
      if (startHere.length < 2) return;
    }
    seenFiles.add(file);
    startHere.push({ file, why: fitWhy(why) || "start here" });
  };
  for (const entry of raw.startHere) {
    if (!isDocFile(entry.file)) pushStart(entry.file, entry.why);
  }
  for (const step of steps) pushStart(step.file, step.title);
  for (const tourStep of spec.steps) pushStart(tourStep.file, tourStep.title);
  for (const entry of raw.startHere) {
    if (isDocFile(entry.file)) pushStart(entry.file, entry.why);
  }
  if (startHere.length === 0 && files[0]) {
    startHere.push({ file: files[0].path, why: "start here" });
  }

  return { tagline, story, parts, flow, steps, startHere };
}

export function fallbackVideoScript(spec: TourSpec, files: SourceFile[]): VideoScript {
  const byPath = fileMap(files);
  const firstFlow = spec.flows[0];
  const flowIds: string[] = [];
  for (const step of firstFlow?.steps ?? []) {
    if (!flowIds.includes(step.moduleId)) flowIds.push(step.moduleId);
  }
  const sources = [...sourceModules(spec)]
    .sort((a, b) => {
      const indexA = flowIds.indexOf(a.id);
      const indexB = flowIds.indexOf(b.id);
      return (indexA < 0 ? Number.MAX_SAFE_INTEGER : indexA) - (indexB < 0 ? Number.MAX_SAFE_INTEGER : indexB);
    })
    .slice(0, MAX_PARTS);

  const parts = sources.map((module) => {
    const sentence = cutWords(firstSentence(module.description), MAX_CAPTION_WORDS) || `${module.name} of this repo.`;
    return {
      moduleId: module.id,
      label: repairLabel(module.name, module.name, module.id),
      icon: iconForModule(module.name),
      caption: plainCaptions(sentence),
    };
  });
  if (parts.length === 0 && spec.modules[0]) {
    const module = spec.modules[0];
    parts.push({
      moduleId: module.id,
      label: repairLabel(module.name, module.name, module.id),
      icon: iconForModule(module.name),
      caption: plainCaptions(`${module.name} of this repo.`),
    });
  }

  const keptIds = new Set(parts.map((part) => part.moduleId));
  const stops: { moduleId: string; caption: Captions }[] = [];
  if (firstFlow) {
    let previous: string | null = null;
    for (const step of firstFlow.steps) {
      if (!keptIds.has(step.moduleId) || step.moduleId === previous) continue;
      previous = step.moduleId;
      const part = parts.find((entry) => entry.moduleId === step.moduleId);
      const note = cutWords(step.note, MAX_CAPTION_WORDS);
      stops.push({ moduleId: step.moduleId, caption: note ? plainCaptions(note) : part?.caption ?? plainCaptions("Part of the main flow.") });
    }
  }
  const flow =
    stops.length >= 2
      ? { subject: cutWords(firstFlow?.title ?? "", MAX_SUBJECT_WORDS) || "the main flow", stops }
      : null;

  const steps: VideoScript["steps"] = [];
  const seenRanges = new Set<string>();
  for (const tourStep of spec.steps) {
    if (steps.length >= 3) break;
    const file = byPath.get(tourStep.file);
    if (!file || !file.content.trim()) continue;
    const lines = normalizeStepLines(tourStep.lines, lineCount(file));
    const key = `${tourStep.file}:${lines[0]}:${lines[1]}`;
    if (seenRanges.has(key)) continue;
    seenRanges.add(key);
    const caption = repairedCaptions(tourStep.narration) ?? plainCaptions("This code runs as part of the tour.");
    const fileLines = file.content.split("\n");
    const firstNonBlank =
      lines[0] +
      Math.max(
        fileLines.slice(lines[0] - 1, lines[1]).findIndex((text) => text.trim().length > 0),
        0,
      );
    steps.push({
      file: tourStep.file,
      lines,
      title: cutWords(tourStep.title, MAX_TITLE_WORDS) || "Code",
      focusLine: clampFocusLine(firstNonBlank, lines),
      callout: cutWords(tourStep.title, MAX_CALLOUT_WORDS) || "what this does",
      caption,
    });
  }

  const startHere: VideoScript["startHere"] = [];
  const seenFiles = new Set<string>();
  const pushStart = (file: string, why: string) => {
    if (startHere.length >= 3 || seenFiles.has(file) || !byPath.has(file)) return;
    if (isDocFile(file) && startHere.length < 2) return;
    seenFiles.add(file);
    startHere.push({ file, why: fitWhy(why) || "start here" });
  };
  for (const step of steps) pushStart(step.file, step.title);
  for (const tourStep of spec.steps) pushStart(tourStep.file, tourStep.title);
  for (const file of files) {
    if (isDocFile(file.path)) pushStart(file.path, "Read the overview first.");
  }
  if (startHere.length === 0 && files[0]) {
    startHere.push({ file: files[0].path, why: "start here" });
  }

  const tagline = plainCaptions(
    cutWords(firstSentence(spec.overview), MAX_CAPTION_WORDS) || `${spec.meta.repo}, explained in one video.`,
  );
  const story: VideoStory = {
    actor: "Someone",
    actorIcon: "person",
    input: "uses it",
    output: "gets a result",
    caption: tagline,
  };

  return { version: VIDEO_SCRIPT_VERSION, source: "fallback", tagline, story, parts, flow, steps, startHere };
}

export function outlineLines(file: SourceFile): string[] {
  const lines = file.content.split("\n");
  const out: string[] = [];
  for (let index = 0; index < lines.length && out.length < MAX_EXCERPT_LINES; index += 1) {
    const text = (lines[index] ?? "").trimEnd();
    if (!text.trim()) continue;
    if (DEFINITION_PATTERNS.some((pattern) => pattern.test(text))) {
      out.push(`${index + 1}| ${text.slice(0, 160)}`);
    }
  }
  return out;
}

function excerpt(file: SourceFile, start: number, end: number): string[] {
  const lines = file.content.split("\n");
  const from = Math.max(1, start);
  const to = Math.min(lines.length, end);
  const out: string[] = [];
  for (let line = from; line <= to && out.length < MAX_EXCERPT_LINES; line += 1) {
    out.push(`${line}| ${lines[line - 1] ?? ""}`);
  }
  return out;
}

export function outlineFiles(spec: TourSpec, files: SourceFile[]): SourceFile[] {
  const byPath = fileMap(files);
  const moduleById = new Map(spec.modules.map((module) => [module.id, module]));
  const paths = new Set<string>();
  for (const flow of spec.flows) {
    for (const stop of flow.steps) {
      const module = moduleById.get(stop.moduleId);
      if (module && isSourceModule(module)) {
        for (const filePath of module.files) paths.add(filePath);
      }
    }
  }
  for (const step of spec.steps) paths.add(step.file);

  return [...paths]
    .map((filePath) => byPath.get(filePath))
    .filter((file): file is SourceFile => Boolean(file))
    .sort((a, b) => {
      const sourceA = isSourcePath(a.path) ? 0 : 1;
      const sourceB = isSourcePath(b.path) ? 0 : 1;
      return sourceA - sourceB || b.score - a.score || a.path.localeCompare(b.path);
    })
    .slice(0, MAX_OUTLINE_FILES);
}

export function buildVideoPrompt(spec: TourSpec, files: SourceFile[]): string {
  const byPath = fileMap(files);

  const modules = sourceModules(spec)
    .map((module) => `- ${module.id} (${module.name}), ${module.files.length} files: ${module.description}`)
    .join("\n");

  const flows = spec.flows
    .map((flow) => `- ${flow.title}: ${flow.summary} (${flow.steps.map((step) => `${step.moduleId}:${step.file}`).join(" -> ")})`)
    .join("\n");

  const outlineBlocks = outlineFiles(spec, files).map((file) => {
    const outline = outlineLines(file);
    return [`## ${file.path} (${lineCount(file)} lines)`, outline.length > 0 ? outline.join("\n") : "(no definitions found)"].join("\n");
  });

  const stepBlocks = spec.steps.map((step) => {
    const file = byPath.get(step.file);
    const excerptLines = file ? excerpt(file, step.lines[0], step.lines[1]) : [];
    return [`## ${step.id} — ${step.title} (${step.file}, lines ${step.lines[0]}-${step.lines[1]})`, excerptLines.join("\n")].join("\n");
  });

  return [
    "Repository overview:",
    spec.overview,
    "",
    "Source modules:",
    modules,
    "",
    "Flows:",
    flows,
    "",
    "File outlines (line| definition) for the flow modules and tour steps:",
    outlineBlocks.join("\n\n"),
    "",
    "Tour steps with numbered source lines (line| code):",
    stepBlocks.join("\n\n"),
    "",
    "Task: write the script for a 60 to 90 second captioned explainer video about this repository, for a non-developer watching on a phone with the sound off.",
    "Rules:",
    "- Every caption uses plain words a non-developer knows. One idea per caption. At most 12 words per caption.",
    '- Beginner captions have no jargon: never write "prototype", "middleware", "dispatch", "memoization", "factory", "registry" or "progressive disclosure".',
    "- Developer captions may name the real functions. Expert captions may be technical.",
    "- parts, flow stops and steps must be things a newcomer can picture in the story. Skip caching, ETags, freshness checks, performance tweaks, internal bookkeeping and error plumbing unless they are what the project is for.",
    '- tagline: one plain sentence about what the project is, at the three depths, that also says who uses it, like "A toolkit developers use to build a website\'s server".',
    '- story: the one picture a non-developer should remember. actor: the person who meets the result day to day, 1 to 3 words ("A visitor" for a web framework, "You" for a search tool, the person using the app built with it for a library); never the developer who builds with the project. actorIcon: one of person, phone, terminal, laptop. input: at most 6 words of what that person sends in ("asks for a web page"). output: at most 6 words of what that person gets back ("gets the page back"). caption: at the three depths; beginner says who builds with the project and for what, in plain words, like "Developers use Express to build the part of a website that answers visitors."',
    "- parts: at most 5 modules a newcomer must know, the ones on the main flow first, in flow order. label: 1 to 3 plain words, a complete phrase that uses the story's words where they fit, like \"Reads the request\" or \"Sends the page\", never a phrase cut short and never vague words like \"Front door\" or \"Shared tools\". caption: each names a concrete example of what that part does for the actor in the story, like \"Reads what the visitor asked for, like the page address\"; never vague words like helpers, tools, background, or everyone loads. icon: one of door, gear, route, inbox, outbox, eye, wrench, box, database, shield, terminal, search, plug, doc, globe, layers.",
    '- flow: the main flow as one real thing moving through the code. subject: the story\'s input in noun form, 1 to 4 words, like "the visitor\'s request". stops: 3 to 5, each with the moduleId of one of your parts and a caption.',
    "- steps: 3 or 4 steps, one per main-flow stop where possible, in flow order. Each step is { file, lines, title, focusLine, callout, caption }: file is a real path from the outlines or tour steps, lines are the 4 to 8 lines that show what that stop does (usually a function's first lines), title is at most 6 plain words like \"The app receives a request\", focusLine is the one line number inside lines that matters most, callout is at most 5 plain words about that line like \"picks the code to run\", caption says what happens there at the three depths.",
    "- startHere: 1 to 3 real code file paths from the input to open first, code files before any Readme or docs (a Readme may be only the third entry), each with a why: one complete phrase of at most 8 words that says why to open it first, never a sentence cut short.",
    "- Keep the JSON compact: no line breaks inside strings.",
  ].join("\n");
}

export async function generateVideoScript(spec: TourSpec, files: SourceFile[]): Promise<VideoScript> {
  let model: string | undefined;
  let provider: string | undefined;
  const reply = await callJson({
    stage: "video",
    label: "Video script",
    system: SYSTEM,
    user: buildVideoPrompt(spec, files),
    schema: videoScriptReplySchema,
    schemaName: "video_script",
    reasoningEffort: "medium",
    maxTokens: 12000,
    onEvent: (event) => {
      if (event.status === "done" && event.model) model = event.model;
      if (event.status === "done" && event.provider) provider = event.provider;
    },
  });

  const repaired = repairVideoScript(reply, spec, files);
  if (repaired.parts.length === 0) return fallbackVideoScript(spec, files);
  return { version: VIDEO_SCRIPT_VERSION, source: "nexus", ...(model ? { model } : {}), ...(provider ? { provider } : {}), ...repaired };
}

export function parseCachedVideoScript(raw: unknown): VideoScript | null {
  const parsed = videoScriptSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

function videoScriptFile(owner: string, repo: string, sha: string): string {
  return join(cacheDir(owner, repo, sha), "video-script.json");
}

export async function readVideoScript(owner: string, repo: string, sha: string): Promise<VideoScript | null> {
  try {
    return parseCachedVideoScript(JSON.parse(await readFile(videoScriptFile(owner, repo, sha), "utf8")));
  } catch {
    return null;
  }
}

export async function writeVideoScript(owner: string, repo: string, sha: string, script: VideoScript): Promise<void> {
  await mkdir(cacheDir(owner, repo, sha), { recursive: true });
  await writeFile(videoScriptFile(owner, repo, sha), JSON.stringify(script), "utf8");
}
