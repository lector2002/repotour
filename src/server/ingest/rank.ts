import type { ImportEdge } from "@/contracts";
import {
  MAIN_SOURCE_DIRS,
  directoryPenalty,
  isSourcePath,
  isSupportPath,
} from "./classify";
import { basename, depthOf, extensionOf } from "./paths";

export { directoryPenalty, isCiOrHiddenPath, isConfigPath, isSourcePath, isSupportPath, isTestPath } from "./classify";

export const MAX_RANKED_FILES = 400;

const ROOT_ENTRY_NAMES = new Set(["main", "app", "server", "cli", "index"]);

const SOURCE_BASE_BONUS = 20;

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

function sameSegment(a: string, b: string): boolean {
  const norm = (value: string) => value.toLowerCase().replace(/[-_]/g, "");
  return norm(a) === norm(b);
}

export function mainPackageDir(paths: string[], repoName: string): string {
  const counts = new Map<string, number>();
  for (const filePath of paths) {
    if (!isSourcePath(filePath)) continue;
    const top = filePath.includes("/") ? (filePath.split("/")[0] ?? "") : "";
    counts.set(top, (counts.get(top) ?? 0) + 1);
  }
  for (const [dir, count] of counts) {
    if (dir && count > 0 && sameSegment(dir, repoName)) return dir;
  }
  let best = "";
  let bestCount = 0;
  for (const [dir, count] of counts) {
    if (count > bestCount || (count === bestCount && dir < best)) {
      best = dir;
      bestCount = count;
    }
  }
  return best;
}

export function sourceBaseBonus(filePath: string, packageDir: string): number {
  if (!isSourcePath(filePath)) return 0;
  const depth = depthOf(filePath);
  const top = depth === 0 ? "" : (filePath.split("/")[0] ?? "");
  if (top === packageDir) return SOURCE_BASE_BONUS * 2;
  if (MAIN_SOURCE_DIRS.has(top)) return SOURCE_BASE_BONUS;
  return SOURCE_BASE_BONUS / 2;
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
  packageDir: string;
};

function entryBonus(filePath: string, ctx: EntryContext): number {
  if (isSupportPath(filePath)) return 0;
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
  for (const edge of edges) {
    if (isSupportPath(edge.from)) continue;
    map.set(edge.to, (map.get(edge.to) ?? 0) + 1);
  }
  return map;
}

export type RankInput = {
  paths: string[];
  content: Map<string, string>;
  edges: ImportEdge[];
  repoName?: string;
};

export function scoreFile(filePath: string, ctx: EntryContext, inDegree: number): number {
  return (
    entryBonus(filePath, ctx) +
    3 * inDegree +
    readmeBonus(filePath) +
    sourceBaseBonus(filePath, ctx.packageDir) +
    directoryPenalty(filePath) -
    2 * depthOf(filePath)
  );
}

export function rankFiles(input: RankInput): Map<string, number> {
  const packageTargets = packageEntryTargets(input.content.get("package.json"));
  const ctx: EntryContext = {
    packageTargets,
    topInit: topInitPath(input.paths),
    packageDir: mainPackageDir(input.paths, input.repoName ?? ""),
  };
  const degrees = inDegrees(input.edges);
  const scored = new Map<string, number>();
  for (const filePath of input.paths) {
    scored.set(filePath, scoreFile(filePath, ctx, degrees.get(filePath) ?? 0));
  }
  return scored;
}

function isMarkdownLike(filePath: string): boolean {
  const ext = extensionOf(filePath);
  return ext === "md" || ext === "mdx" || ext === "rst";
}

function tieBreakRank(filePath: string): number {
  if (isSupportPath(filePath)) return 3;
  if (isSourcePath(filePath)) return 0;
  return isMarkdownLike(filePath) ? 2 : 1;
}

export function topRanked(scores: Map<string, number>, limit = MAX_RANKED_FILES): string[] {
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1] || tieBreakRank(a[0]) - tieBreakRank(b[0]) || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([filePath]) => filePath);
}
