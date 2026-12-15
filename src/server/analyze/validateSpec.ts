import {
  tourSpecSchema,
  type FileSummary,
  type Flow,
  type ImportEdge,
  type Module,
  type ModuleEdge,
  type RepoMeta,
  type SourceFile,
  type TourSpec,
  type TourStep,
} from "@/contracts";
import { extractSymbols } from "@/server/ingest";
import { isCiOrHiddenPath, isConfigPath, isDocPath, isTestPath } from "@/server/ingest/classify";
import { dirname, extensionOf } from "@/server/ingest/paths";
import { countLines } from "@/server/ingest/text";
import { isFixturePath } from "./fileSummaries";

export type RawModule = { id: string; name: string; description: string; files: string[] };
export type RawFlow = { id: string; title: string; summary: string; steps: { moduleId: string; file: string; note: string }[] };

export type ValidateInput = {
  meta: RepoMeta;
  overview: string;
  modules: RawModule[];
  flows: RawFlow[];
  steps: TourStep[];
  files: SourceFile[];
  summaries: FileSummary[];
  edges: ImportEdge[];
};

export const MAX_STEP_LINES = 40;
const OTHER_DESCRIPTION = "Files that did not fit another module.";

function clamp(value: number, low: number, high: number): number {
  if (!Number.isFinite(value)) return low;
  return Math.min(Math.max(Math.round(value), low), high);
}

function kebab(value: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "module";
}

function uniqueId(base: string, used: Set<string>): string {
  if (!used.has(base)) return base;
  let index = 2;
  while (used.has(`${base}-${index}`)) index += 1;
  return `${base}-${index}`;
}

function otherModule(modules: Module[], usedIds: Set<string>): Module {
  const existing = modules.find((module) => module.id === "other");
  if (existing) return existing;
  const id = uniqueId("other", usedIds);
  usedIds.add(id);
  const module: Module = { id, name: "Other", description: OTHER_DESCRIPTION, files: [] };
  modules.push(module);
  return module;
}

const SUPPORT_DIRS = new Set(["example", "examples", "sample", "samples", "demo", "demos", "benchmark", "benchmarks", "bench", "fixtures", "__fixtures__", "testdata"]);

function isExampleFile(filePath: string): boolean {
  const segments = filePath.toLowerCase().split("/").slice(0, -1);
  return segments.some((segment) => SUPPORT_DIRS.has(segment) && segment !== "fixtures" && segment !== "__fixtures__" && segment !== "testdata");
}

export function isSupportFile(filePath: string): boolean {
  if (isTestPath(filePath) || isDocPath(filePath) || isConfigPath(filePath) || isCiOrHiddenPath(filePath)) return true;
  const ext = extensionOf(filePath);
  return ["md", "mdx", "rst"].includes(ext);
}

function supportShare(module: Module): number {
  if (module.files.length === 0) return 0;
  return module.files.filter((filePath) => isSupportFile(filePath)).length / module.files.length;
}

function isTestLike(filePath: string): boolean {
  return !isExampleFile(filePath) && (isTestPath(filePath) || isFixturePath(filePath));
}

export function mergeSupportModules(modules: Module[]): Module[] {
  const support = modules.filter((module) => supportShare(module) > 0.5);
  if (support.length <= 2) return modules;

  const kept = modules.filter((module) => supportShare(module) <= 0.5);
  const usedIds = new Set(modules.map((module) => module.id));
  const supportFiles = support.flatMap((module) => module.files);
  const testsFiles = supportFiles.filter((filePath) => isTestLike(filePath));
  const otherFiles = supportFiles.filter((filePath) => !isTestLike(filePath));

  const merged: Module[] = [...kept];
  if (testsFiles.length > 0) {
    const id = uniqueId("tests", usedIds);
    usedIds.add(id);
    merged.push({ id, name: "Tests", description: "Tests, fixtures and test data.", files: testsFiles });
  }
  if (otherFiles.length > 0) {
    const id = uniqueId("examples-and-docs", usedIds);
    merged.push({ id, name: "Examples & docs", description: "Examples, documentation, configuration and CI.", files: otherFiles });
  }

  return merged;
}

export function repairModules(raw: RawModule[], files: SourceFile[]): { modules: Module[]; owner: Map<string, string> } {
  const paths = files.map((file) => file.path);
  const valid = new Set(paths);
  const owner = new Map<string, string>();
  const usedIds = new Set<string>();
  const modules: Module[] = [];

  for (const candidate of raw) {
    const id = uniqueId(kebab(candidate.id), usedIds);
    usedIds.add(id);
    const kept: string[] = [];
    for (const filePath of candidate.files) {
      if (!valid.has(filePath) || owner.has(filePath)) continue;
      kept.push(filePath);
      owner.set(filePath, id);
    }
    modules.push({ id, name: candidate.name.trim() || id, description: candidate.description.trim(), files: kept });
  }

  const dirCounts = new Map<string, Map<string, number>>();
  for (const module of modules) {
    const perModule = new Map<string, number>();
    for (const filePath of module.files) {
      const dir = dirname(filePath);
      perModule.set(dir, (perModule.get(dir) ?? 0) + 1);
    }
    dirCounts.set(module.id, perModule);
  }

  for (const filePath of paths) {
    if (owner.has(filePath)) continue;
    const dir = dirname(filePath);
    let bestId: string | null = null;
    let bestCount = 0;
    for (const module of modules) {
      const count = dirCounts.get(module.id)?.get(dir) ?? 0;
      if (count > bestCount) {
        bestId = module.id;
        bestCount = count;
      }
    }
    const target = bestId ? modules.find((module) => module.id === bestId) : undefined;
    const home = target ?? otherModule(modules, usedIds);
    home.files.push(filePath);
    owner.set(filePath, home.id);
  }

  const kept = modules.filter((module) => module.files.length > 0);
  const merged = mergeSupportModules(kept);
  if (merged === kept) return { modules: merged, owner };

  const mergedOwner = new Map<string, string>();
  for (const module of merged) {
    for (const filePath of module.files) mergedOwner.set(filePath, module.id);
  }
  return { modules: merged, owner: mergedOwner };
}

export function repairLines(
  file: SourceFile,
  requested: [number, number],
  symbol?: string,
): { lines: [number, number]; symbol?: string } {
  const total = Math.max(1, file.lines || countLines(file.content));
  const match = symbol ? extractSymbols(file.content, file.path).find((entry) => entry.name === symbol) : undefined;
  if (match) {
    const start = clamp(match.line, 1, total);
    const end = Math.min(clamp(match.endLine, start, total), start + MAX_STEP_LINES - 1);
    return { lines: [start, Math.max(start, end)], symbol: match.name };
  }
  const start = clamp(requested[0], 1, total);
  const end = Math.min(clamp(requested[1], start, total), start + MAX_STEP_LINES - 1);
  return { lines: [start, end] };
}

export function repairFlows(raw: RawFlow[], owner: Map<string, string>): Flow[] {
  const flows: Flow[] = [];
  const usedIds = new Set<string>();
  for (const candidate of raw) {
    const steps = candidate.steps
      .filter((step) => owner.has(step.file))
      .map((step) => ({ moduleId: owner.get(step.file) ?? step.moduleId, file: step.file, note: step.note }));
    if (steps.length === 0) continue;
    const id = uniqueId(kebab(candidate.id), usedIds);
    usedIds.add(id);
    flows.push({ id, title: candidate.title, summary: candidate.summary, steps });
  }
  return flows;
}

export function repairSteps(raw: TourStep[], owner: Map<string, string>, files: Map<string, SourceFile>): TourStep[] {
  const steps: TourStep[] = [];
  const usedIds = new Set<string>();
  for (const candidate of raw) {
    const file = files.get(candidate.file);
    if (!file) continue;
    const repaired = repairLines(file, candidate.lines, candidate.symbol);
    const id = uniqueId(kebab(candidate.id), usedIds);
    usedIds.add(id);
    steps.push({
      id,
      title: candidate.title,
      moduleId: owner.get(file.path) ?? candidate.moduleId,
      file: file.path,
      lines: repaired.lines,
      ...(repaired.symbol ? { symbol: repaired.symbol } : {}),
      narration: candidate.narration,
    });
  }

  return steps.map((step, index) => {
    const previous = steps[index - 1];
    if (!previous || previous.moduleId === step.moduleId) return step;
    return { ...step, edge: { from: previous.moduleId, to: step.moduleId } };
  });
}

export function buildModuleEdges(modules: Module[], owner: Map<string, string>, edges: ImportEdge[], flows: Flow[]): ModuleEdge[] {
  const known = new Set(modules.map((module) => module.id));
  const counts = new Map<string, number>();
  for (const edge of edges) {
    const from = owner.get(edge.from);
    const to = owner.get(edge.to);
    if (!from || !to || from === to || !known.has(from) || !known.has(to)) continue;
    const key = `${from}\u0000${to}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const imports: ModuleEdge[] = [...counts.entries()]
    .map(([key, weight]) => {
      const [from, to] = key.split("\u0000");
      return { from: from ?? "", to: to ?? "", kind: "import" as const, weight };
    })
    .sort((a, b) => b.weight - a.weight || a.from.localeCompare(b.from) || a.to.localeCompare(b.to));

  const flowCounts = new Map<string, { from: string; to: string; label: string; weight: number }>();
  for (const flow of flows) {
    for (let index = 1; index < flow.steps.length; index += 1) {
      const from = flow.steps[index - 1]?.moduleId;
      const to = flow.steps[index]?.moduleId;
      if (!from || !to || from === to || !known.has(from) || !known.has(to)) continue;
      const key = `${from}\u0000${to}\u0000${flow.title}`;
      const current = flowCounts.get(key);
      if (current) current.weight += 1;
      else flowCounts.set(key, { from, to, label: flow.title, weight: 1 });
    }
  }

  const flowEdges: ModuleEdge[] = [...flowCounts.values()].map((entry) => ({
    from: entry.from,
    to: entry.to,
    kind: "flow" as const,
    weight: entry.weight,
    label: entry.label,
  }));

  return [...imports, ...flowEdges];
}

export function validateSpec(input: ValidateInput): TourSpec {
  const { modules, owner } = repairModules(input.modules, input.files);
  const files = new Map(input.files.map((file) => [file.path, file]));
  const flows = repairFlows(input.flows, owner);
  const steps = repairSteps(input.steps, owner, files);
  if (steps.length < 3) {
    throw new Error(`Tour has ${steps.length} valid step${steps.length === 1 ? "" : "s"}; at least 3 are needed.`);
  }
  const moduleEdges = buildModuleEdges(modules, owner, input.edges, flows);

  return tourSpecSchema.parse({
    version: 1,
    meta: input.meta,
    overview: input.overview,
    modules,
    moduleEdges,
    flows,
    steps,
    files: input.summaries,
  });
}
