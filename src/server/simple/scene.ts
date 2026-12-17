import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { simpleSceneRecordSchema, simpleSceneReplySchema, simpleSceneSchema, type SimpleSceneRecord, type SimpleSceneReply, type SourceFile, type TourSpec } from "@/contracts";
import { cacheDir } from "@/server/ingest";
import { latestTourSha, readTour, readTourBundle } from "@/server/analyze/store";
import { callJson } from "@/server/nexus/client";
import { outlineFiles, outlineLines } from "@/server/video/script";

const MAX_PROMPT_CHARS = 18000;
const MAX_MODULE_FILES = 6;
const MAX_STATIONS = 6;
const MAX_STEPS = 7;
const MAX_STATE_PAIRS = 4;
const SNIPPET_LINES = 12;

const SYSTEM = [
  "You draw a tiny picture story of one software project for a person who has never written code.",
  "Answer with JSON only, no prose.",
  "Pick the one main journey a newcomer should follow: what happens when someone uses this project. Prefer the flow in the input that best shows what the project does for its user.",
  "Follow only the normal, successful path. Leave out errors, special cases and optional extras.",
  "The first station is the person or program that uses the project, like \"You\", \"Your browser\" or \"Your program\". The first step starts there, and the last step brings the result back there.",
  "Write for a 12-year-old who has never coded. Avoid technical words such as header, query, parse, normalize, endpoint, JSON, middleware, router, encode, instance or prototype; say what they mean in everyday words instead, like \"the address you typed\" or \"the list of pages\".",
  "In each say, name who acts: the project by its name, or the part, like \"Express finds the page you asked for.\"",
  "stations: 2 to 6 parts of the project from the input modules, in the order the journey first meets them. sentence: one short sentence on what this part does. module: the id of the input module this part is.",
  'name: say what the part does for the request in 1 to 3 everyday words, like "Front door", "Login check" or "Page builder". Never use vague words like core, shared, helpers, utils, common, details, manager or handler.',
  "kind: one of person, entry, router, checker, worker, helper, storage, package, answer.",
  "- person: the person or program that uses the project.",
  "- entry: where a request or call comes in.",
  "- router: picks which way the request goes.",
  "- checker: checks or changes the request before it goes on (middleware, login, validation).",
  "- worker: does the main job.",
  "- helper: small tools the other parts borrow.",
  "- storage: holds data, settings or lists.",
  "- package: an outside library the project uses (shown as books).",
  "- answer: builds or sends the answer back.",
  "The first station is the person. The first step is at the person station. Two parts get the same kind only when they do the same kind of job.",
  'ball: 1 to 4 words for the one thing that travels through the picture, like "your page request" or "the text to color".',
  "steps: 5 to 7. Each step moves the ball to one station; two steps in a row never use the same station. The ball may come back to an earlier station, for example with the answer.",
  'say: one sentence of at most 14 words in the present tense, in everyday words, about what happens at this step, like "Express checks who you are before it shows the page." Never use code names, file names, dots between words, brackets, underscores or camelCase.',
  'carrying: at most 8 words on what the ball holds right now, like "a request for the page /users/1".',
  "file: a file path from the input where this step happens.",
  "state: 1 to 4 short name and value pairs showing what the request or the answer holds at this step, like Address: /users/1 or Status: 200.",
  "line: the line number of the definition in that file where this step happens, taken from the outlines.",
  "Use only parts, files and facts from the input. Do not invent features.",
].join("\n");

function moduleBlock(spec: TourSpec, fileLimit: number): string {
  return spec.modules
    .map((module) => {
      const files = fileLimit > 0 ? module.files.slice(0, fileLimit) : [];
      const lines = [`- ${module.id} | ${module.name}: ${module.description}`];
      if (files.length > 0) lines.push(`  files: ${files.join(", ")}`);
      return lines.join("\n");
    })
    .join("\n");
}

function flowBlock(spec: TourSpec, includeNotes: boolean): string {
  return spec.flows
    .map((flow) => {
      const lines = [`- ${flow.title}: ${flow.summary}`];
      for (const step of flow.steps) lines.push(includeNotes ? `  ${step.file}: ${step.note}` : `  ${step.file}`);
      return lines.join("\n");
    })
    .join("\n");
}

function stepBlock(spec: TourSpec): string {
  return spec.steps.map((step) => `- ${step.title} | ${step.file}`).join("\n");
}

function outlineBlock(spec: TourSpec, files: SourceFile[]): string {
  return outlineFiles(spec, files)
    .map((file) => {
      const outline = outlineLines(file);
      return [`## ${file.path}`, outline.length > 0 ? outline.join("\n") : "(no definitions found)"].join("\n");
    })
    .join("\n\n");
}

function compose(spec: TourSpec, files: SourceFile[], includeOutlines: boolean, fileLimit: number, includeNotes: boolean): string {
  const sections = [
    "Overview:",
    spec.overview,
    "",
    "Modules:",
    moduleBlock(spec, fileLimit),
    "",
    "Flows:",
    flowBlock(spec, includeNotes),
  ];
  if (includeOutlines) {
    sections.push("", "File outlines (line| definition) for the flow modules and tour steps:", outlineBlock(spec, files));
  }
  sections.push("", "Tour steps:", stepBlock(spec));
  return sections.join("\n");
}

export function buildScenePrompt(spec: TourSpec, files: SourceFile[]): { system: string; user: string } {
  let user = compose(spec, files, true, MAX_MODULE_FILES, true);
  if (user.length > MAX_PROMPT_CHARS) {
    user = compose(spec, files, false, MAX_MODULE_FILES, true);
  }
  for (const limit of [3, 1, 0]) {
    if (user.length <= MAX_PROMPT_CHARS) break;
    user = compose(spec, files, false, limit, true);
  }
  if (user.length > MAX_PROMPT_CHARS) {
    const trimmed: TourSpec = {
      ...spec,
      overview: spec.overview.slice(0, 2000),
      flows: spec.flows.map((flow) => ({
        ...flow,
        steps: flow.steps.map((step) => ({ ...step, note: step.note.slice(0, 240) })),
      })),
    };
    user = compose(trimmed, files, false, 0, true);
  }
  if (user.length > MAX_PROMPT_CHARS) {
    user = compose(spec, files, false, 0, false);
  }
  return { system: SYSTEM, user };
}

type RawReply = {
  title?: unknown;
  ball?: unknown;
  stations?: Array<{ id?: unknown; name?: unknown; sentence?: unknown; kind?: unknown; module?: unknown }>;
  steps?: Array<{ station?: unknown; say?: unknown; carrying?: unknown; file?: unknown; lines?: unknown; line?: unknown; state?: unknown }>;
};

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function outlineMap(files: SourceFile[]): Map<string, number[]> {
  const map = new Map<string, number[]>();
  for (const file of files) {
    const lines: number[] = [];
    for (const entry of outlineLines(file)) {
      const line = Number(entry.split("|")[0]);
      if (Number.isInteger(line) && line > 0) lines.push(line);
    }
    map.set(file.path, lines);
  }
  return map;
}

function repairedState(value: unknown): Array<{ name: string; value: string }> {
  if (!Array.isArray(value)) return [];
  const out: Array<{ name: string; value: string }> = [];
  for (const item of value) {
    const pair = (item ?? {}) as { name?: unknown; value?: unknown };
    const name = asString(pair.name).trim();
    const valueText = asString(pair.value).trim();
    if (!name || !valueText) continue;
    out.push({ name, value: valueText });
    if (out.length >= MAX_STATE_PAIRS) break;
  }
  return out;
}

export function repairScene(reply: unknown, spec: TourSpec, files: SourceFile[] = []): unknown {
  const raw = (reply ?? {}) as RawReply;
  const stationsIn = Array.isArray(raw.stations) ? raw.stations : [];
  const stepsIn = Array.isArray(raw.steps) ? raw.steps : [];
  const known = new Set(stationsIn.map((station) => asString(station?.id)).filter(Boolean));

  let steps = stepsIn
    .filter((step) => known.has(asString(step?.station)))
    .map((step) => ({
      station: asString(step?.station),
      say: asString(step?.say),
      carrying: asString(step?.carrying),
      file: asString(step?.file),
      state: repairedState(step?.state),
      line: typeof step?.line === "number" ? step.line : undefined,
    }));
  steps = dropRepeats(steps).slice(0, MAX_STEPS);

  const usedOrder: string[] = [];
  for (const step of steps) {
    if (!usedOrder.includes(step.station)) usedOrder.push(step.station);
  }
  const kept = new Set(usedOrder.slice(0, MAX_STATIONS));
  const stations = stationsIn.filter((station) => kept.has(asString(station?.id)));

  steps = dropRepeats(steps.filter((step) => kept.has(step.station)));

  const moduleById = new Map(spec.modules.map((module) => [module.id, module]));
  const fileSet = new Set(spec.files.map((file) => file.path));
  const stationById = new Map(stations.map((station) => [asString(station?.id), station]));
  const linesByFile = new Map<string, [number, number]>();
  for (const step of spec.steps) {
    if (!linesByFile.has(step.file)) linesByFile.set(step.file, [step.lines[0], step.lines[1]]);
  }
  const outlines = outlineMap(files);
  const lengthByFile = new Map(files.map((file) => [file.path, Math.max(1, file.content.split("\n").length)]));

  const repairedSteps = steps.map((step) => {
    const station = stationById.get(step.station);
    const moduleId = asString(station?.module);
    const module = moduleById.get(moduleId);
    const file = fileSet.has(step.file) ? step.file : (module?.files[0] ?? "");
    const outline = outlines.get(file) ?? [];
    const fileLength = lengthByFile.get(file);
    let lines: [number, number] | undefined;
    let line: number | undefined;
    if (step.line !== undefined && fileLength !== undefined && outline.includes(step.line)) {
      line = step.line;
      lines = [line, Math.min(line + SNIPPET_LINES - 1, fileLength)];
    } else if (linesByFile.has(file)) {
      const tourLines = linesByFile.get(file)!;
      lines = [tourLines[0], tourLines[1]];
    } else if (outline.length > 0 && fileLength !== undefined) {
      line = outline[0]!;
      lines = [line, Math.min(line + SNIPPET_LINES - 1, fileLength)];
    }
    return {
      station: step.station,
      say: step.say,
      carrying: step.carrying,
      file,
      state: step.state,
      ...(line !== undefined ? { line } : {}),
      ...(lines ? { lines } : {}),
    };
  });

  return {
    title: asString(raw.title),
    ball: asString(raw.ball),
    stations: stations.map((station) => ({
      id: asString(station?.id),
      name: asString(station?.name),
      sentence: asString(station?.sentence),
      kind: asString(station?.kind).trim().toLowerCase(),
      module: asString(station?.module),
    })),
    steps: repairedSteps,
  };
}

function dropRepeats<T extends { station: string }>(steps: T[]): T[] {
  const out: T[] = [];
  for (const step of steps) {
    if (out.length > 0 && out[out.length - 1]!.station === step.station) continue;
    out.push(step);
  }
  return out;
}

function sceneFile(owner: string, repo: string, sha: string): string {
  return join(cacheDir(owner, repo, sha), "simple-scene.json");
}

export class NoTourError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NoTourError";
  }
}

export async function generateSimpleScene(owner: string, repo: string): Promise<SimpleSceneRecord> {
  const sha = await latestTourSha(owner, repo);
  if (!sha) throw new NoTourError(`No tour found for ${owner}/${repo}. Analyze the repo first.`);
  const spec = await readTour(owner, repo, sha);
  if (!spec) throw new NoTourError(`The cached tour for ${owner}/${repo} could not be read.`);
  const bundle = await readTourBundle(owner, repo, sha);
  const files = bundle?.files ?? [];

  let model = "";
  let provider: string | undefined;
  let ms = 0;
  let attempts = 0;
  const prompt = buildScenePrompt(spec, files);

  const ask = async (user: string): Promise<SimpleSceneReply> => {
    attempts += 1;
    return callJson({
      stage: "video",
      label: "Simple scene",
      system: prompt.system,
      user,
      schema: simpleSceneReplySchema,
      schemaName: "simple_scene",
      reasoningEffort: "medium",
      maxTokens: 12000,
      onEvent: (event) => {
        if (event.status === "done") {
          if (event.model) model = event.model;
          if (event.provider) provider = event.provider;
          if (typeof event.ms === "number") ms += event.ms;
        }
        if (event.status === "retry") attempts += 1;
      },
    });
  };

  let reply = await ask(prompt.user);
  let parsed = simpleSceneSchema.safeParse(repairScene(reply, spec, files));
  if (!parsed.success) {
    const problems = parsed.error.issues.slice(0, 6).map((issue) => issue.message).join("; ");
    reply = await ask(`${prompt.user}\n\nThe previous answer broke these rules: ${problems}`);
    parsed = simpleSceneSchema.safeParse(repairScene(reply, spec, files));
  }
  if (!parsed.success) {
    const detail = parsed.error.issues.slice(0, 4).map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`).join("; ");
    throw new Error(`The simple scene for ${owner}/${repo} was not valid after repair. ${detail}`);
  }

  const record: SimpleSceneRecord = {
    version: 3,
    owner,
    repo,
    sha,
    scene: parsed.data,
    model,
    ...(provider ? { provider } : {}),
    ms,
    attempts,
    generatedAt: Date.now(),
  };

  await mkdir(cacheDir(owner, repo, sha), { recursive: true });
  await writeFile(sceneFile(owner, repo, sha), JSON.stringify(record), "utf8");
  return record;
}

export async function readSimpleScene(owner: string, repo: string): Promise<SimpleSceneRecord | null> {
  const sha = await latestTourSha(owner, repo);
  if (!sha) return null;
  try {
    const raw = JSON.parse(await readFile(sceneFile(owner, repo, sha), "utf8")) as unknown;
    const parsed = simpleSceneRecordSchema.safeParse(raw);
    if (!parsed.success) return null;
    if (parsed.data.sha !== sha) return null;
    return parsed.data;
  } catch {
    return null;
  }
}
