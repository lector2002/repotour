import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { promisify } from "node:util";
import { MAX_TOTAL_BYTES } from "./tarball";
import { MAX_FILE_BYTES, capMarkdown, skipReason } from "./filters";
import type { ProgressFn, SourceCandidate } from "./types";

const run = promisify(execFile);

const SKIP_DIRS = new Set([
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
  "cache",
  "output",
  ".droid-tasks",
]);

async function gitHead(cwd: string): Promise<string | null> {
  try {
    const { stdout } = await run("git", ["rev-parse", "HEAD"], { cwd, windowsHide: true });
    const sha = stdout.trim();
    return /^[0-9a-f]{40}$/.test(sha) ? sha : null;
  } catch {
    return null;
  }
}

async function walk(root: string, dir: string, out: string[], budget: { bytes: number }): Promise<void> {
  let entries: import("node:fs").Dirent[];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const absolute = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) await walk(root, absolute, out, budget);
      continue;
    }
    if (!entry.isFile()) continue;
    const bytes = await readFile(absolute);
    budget.bytes += bytes.length;
    if (budget.bytes > MAX_TOTAL_BYTES) throw new Error("Local source is larger than 60 MB");
    if (bytes.length > MAX_FILE_BYTES) continue;
    const relativePath = relative(root, absolute).replace(/\\/g, "/");
    const content = bytes.toString("utf8");
    if (skipReason(relativePath, content, bytes, { local: true })) continue;
    out.push(relativePath);
  }
}

async function contentHash(root: string, paths: string[]): Promise<string> {
  const hash = createHash("sha1");
  for (const filePath of paths) {
    hash.update(filePath);
    hash.update("\u0000");
    hash.update(await readFile(join(root, filePath)));
    hash.update("\u0000");
  }
  return hash.digest("hex");
}

export async function readLocalSource(onProgress?: ProgressFn): Promise<{ files: SourceCandidate[]; sha: string }> {
  const root = process.cwd();
  onProgress?.("Reading local workspace");
  const paths: string[] = [];
  await walk(root, root, paths, { bytes: 0 });
  paths.sort();

  const sha = (await gitHead(root)) ?? (await contentHash(root, paths));
  const files: SourceCandidate[] = [];
  for (const filePath of paths) {
    const bytes = await readFile(join(root, filePath));
    files.push({ path: filePath, content: bytes.toString("utf8"), size: bytes.length });
  }
  onProgress?.(`Read ${files.length} source files`);
  return { files: capMarkdown(files), sha };
}
