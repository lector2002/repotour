import { averageLineLength } from "./text";
import { basename, depthOf, extensionOf } from "./paths";
import { isBinaryExtension, languageForPath } from "./languages";

export const MAX_FILE_BYTES = 200 * 1024;
export const MAX_MARKDOWN_FILES = 10;

const SKIPPED_DIRS = new Set([
  "node_modules",
  "vendor",
  "dist",
  "build",
  "out",
  ".next",
  "coverage",
  "__pycache__",
  ".git",
  "target",
  "third_party",
  "generated",
]);

const LOCAL_ONLY_DIRS = new Set(["cache", "output", ".droid-tasks"]);

const LOCKFILES = new Set([
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "poetry.lock",
  "cargo.lock",
  "go.sum",
  "composer.lock",
  "gemfile.lock",
  "uv.lock",
]);

export type SkipReason =
  | "vendored"
  | "lockfile"
  | "binary"
  | "map"
  | "large"
  | "minified"
  | "no-language"
  | "secret";

export type FilterOptions = { local?: boolean };

export function isLockfile(filePath: string): boolean {
  return LOCKFILES.has(basename(filePath).toLowerCase());
}

export function isVendoredPath(filePath: string, options: FilterOptions = {}): boolean {
  const segments = filePath.toLowerCase().split("/");
  for (const segment of segments.slice(0, -1)) {
    if (SKIPPED_DIRS.has(segment)) return true;
    if (options.local && LOCAL_ONLY_DIRS.has(segment)) return true;
  }
  return false;
}

export function hasNulByte(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, 8192);
  for (let index = 0; index < limit; index += 1) {
    if (bytes[index] === 0) return true;
  }
  return false;
}

export function isMinifiedPath(filePath: string): boolean {
  const name = basename(filePath).toLowerCase();
  return name.endsWith(".min.js") || name.endsWith(".min.css") || name.endsWith(".min.mjs");
}

export function isMinifiedContent(content: string): boolean {
  return averageLineLength(content) > 300;
}

export function skipReason(
  filePath: string,
  content: string,
  bytes: Uint8Array,
  options: FilterOptions = {},
): SkipReason | null {
  const name = basename(filePath).toLowerCase();
  if (options.local && (name === ".env" || name.startsWith(".env."))) return "secret";
  if (isVendoredPath(filePath, options)) return "vendored";
  if (isLockfile(filePath)) return "lockfile";
  if (name.endsWith(".map")) return "map";
  if (isBinaryExtension(filePath)) return "binary";
  if (hasNulByte(bytes)) return "binary";
  if (bytes.length > MAX_FILE_BYTES) return "large";
  if (isMinifiedPath(filePath) || isMinifiedContent(content)) return "minified";
  if (!languageForPath(filePath)) return "no-language";
  return null;
}

export function isMarkdownPath(filePath: string): boolean {
  const ext = extensionOf(filePath);
  return ext === "md" || ext === "mdx";
}

export function markdownPriority(filePath: string): number {
  const name = basename(filePath).toLowerCase();
  const depth = depthOf(filePath);
  if (name === "readme.md" || name === "readme.mdx") return -1000 + depth;
  if (name.startsWith("readme")) return -900 + depth;
  if (depth === 0) return -500 + depth;
  if (/(^|\/)docs?\//i.test(filePath)) return -100 + depth;
  return depth;
}

export function capMarkdown<T extends { path: string }>(items: T[]): T[] {
  const markdown = items.filter((item) => isMarkdownPath(item.path));
  if (markdown.length <= MAX_MARKDOWN_FILES) return items;
  const keep = new Set(
    [...markdown]
      .sort((a, b) => markdownPriority(a.path) - markdownPriority(b.path))
      .slice(0, MAX_MARKDOWN_FILES)
      .map((item) => item.path),
  );
  return items.filter((item) => !isMarkdownPath(item.path) || keep.has(item.path));
}
