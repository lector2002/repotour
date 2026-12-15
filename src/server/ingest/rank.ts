import type { ImportEdge } from "@/contracts";
import { basename, depthOf, extensionOf } from "./paths";

export const MAX_RANKED_FILES = 400;

const ROOT_ENTRY_NAMES = new Set(["main", "app", "server", "cli", "index"]);
const TEST_DIRS = new Set([
  "test",
  "tests",
  "__tests__",
  "spec",
  "specs",
  "e2e",
  "examples",
  "example",
  "samples",
  "fixtures",
  "benchmarks",
  "bench",
]);
const DOC_DIRS = new Set(["docs", "doc", "documentation"]);

type PackageJson = { main?: unknown; module?: unknown; bin?: unknown; exports?: unknown };

function collectStrings(value: unknown, out: string[]): void {
  if (typeof value === "string") {
    out.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out);
    return;
  }
  if (value && typeof value === "object") {
    for (const item of Object.values(value)) collectStrings(item, out);
  }
}

function normalizeTarget(target: string): string {
  return target.replace(/^\.\//, "").replace(/^\/+/, "").split("?")[0] ?? "";
}

export function packageEntryTargets(content: string | undefined): Set<string> {
  const targets = new Set<string>();
  if (!content) return targets;
  let parsed: PackageJson;
  try {
    parsed = JSON.parse(content) as PackageJson;
  } catch {
    return targets;
  }
  const raw: string[] = [];
  collectStrings(parsed.main, raw);
  collectStrings(parsed.module, raw);
  collectStrings(parsed.bin, raw);
  collectStrings(parsed.exports, raw);
  for (const item of raw) {
    if (item.startsWith(".") || /^[\w@]/.test(item)) targets.add(normalizeTarget(item));
  }
  return targets;
}

export function isTestPath(filePath: string): boolean {
  const name = basename(filePath).toLowerCase();
  if (/\.(test|spec)\.[a-z]+$/.test(name)) return true;
  if (/^test_.+\.py$/.test(name) || /^conftest\.py$/.test(name)) return true;
  if (/_test\.go$/.test(name) || /_test\.rb$/.test(name)) return true;
  const segments = filePath.toLowerCase().split("/").slice(0, -1);
  return segments.some((segment) => TEST_DIRS.has(segment));
}

function isDocPath(filePath: string): boolean {
  const segments = filePath.toLowerCase().split("/").slice(0, -1);
  return segments.some((segment) => DOC_DIRS.has(segment));
}

export function directoryPenalty(filePath: string): number {
  if (isTestPath(filePath)) return -60;
  if (isDocPath(filePath)) return -25;
  return 0;
}

export function readmeBonus(filePath: string): number {
  const name = basename(filePath).toLowerCase();
  if (!name.startsWith("readme")) return 0;
  const depth = depthOf(filePath);
  return depth === 0 ? 40 : 12;
}

function topInitPath(paths: string[]): string | null {
  let best: string | null = null;
  for (const filePath of paths) {
    if (basename(filePath) !== "__init__.py") continue;
    if (!best || depthOf(filePath) < depthOf(best)) best = filePath;
  }
  return best;
}

type EntryContext = {
  packageTargets: Set<string>;
  topInit: string | null;
};

function entryBonus(filePath: string, ctx: EntryContext): number {
  if (directoryPenalty(filePath) < 0) return 0;
  const name = basename(filePath).toLowerCase();
  const stem = extensionOf(filePath) ? name.slice(0, name.lastIndexOf(".")) : name;
  const depth = depthOf(filePath);
  if (ctx.packageTargets.has(filePath)) return 120;
  if (name === "__main__.py") return 60;
  if (filePath === ctx.topInit) return 40;
  if (name === "setup.py" || name === "pyproject.toml") return 30;
  if (ROOT_ENTRY_NAMES.has(stem)) return depth === 0 ? 60 : depth === 1 ? 25 : 0;
  return 0;
}

function inDegrees(edges: ImportEdge[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const edge of edges) map.set(edge.to, (map.get(edge.to) ?? 0) + 1);
  return map;
}

export type RankInput = {
  paths: string[];
  content: Map<string, string>;
  edges: ImportEdge[];
};

export function scoreFile(filePath: string, ctx: EntryContext, inDegree: number): number {
  return (
    entryBonus(filePath, ctx) +
    3 * inDegree +
    readmeBonus(filePath) +
    directoryPenalty(filePath) -
    2 * depthOf(filePath)
  );
}

export function rankFiles(input: RankInput): Map<string, number> {
  const packageTargets = packageEntryTargets(input.content.get("package.json"));
  const ctx: EntryContext = { packageTargets, topInit: topInitPath(input.paths) };
  const degrees = inDegrees(input.edges);
  const scored = new Map<string, number>();
  for (const filePath of input.paths) {
    scored.set(filePath, scoreFile(filePath, ctx, degrees.get(filePath) ?? 0));
  }
  return scored;
}

const CODE_EXTENSIONS = new Set([
  "ts",
  "tsx",
  "js",
  "jsx",
  "mjs",
  "cjs",
  "py",
  "go",
  "rs",
  "java",
  "rb",
  "php",
  "c",
  "h",
  "cpp",
  "cs",
  "kt",
  "swift",
  "scala",
]);

function tieBreakRank(filePath: string): number {
  const name = basename(filePath);
  if (name.startsWith(".")) return 3;
  return CODE_EXTENSIONS.has(extensionOf(filePath)) ? 0 : isMarkdownLike(filePath) ? 2 : 1;
}

function isMarkdownLike(filePath: string): boolean {
  const ext = extensionOf(filePath);
  return ext === "md" || ext === "mdx" || ext === "rst";
}

export function topRanked(scores: Map<string, number>, limit = MAX_RANKED_FILES): string[] {
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1] || tieBreakRank(a[0]) - tieBreakRank(b[0]) || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([filePath]) => filePath);
}
