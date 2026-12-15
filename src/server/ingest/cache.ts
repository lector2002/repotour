import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { importEdgeSchema, repoMetaSchema, type ImportEdge, type RepoMeta, type SourceFile } from "@/contracts";
import { z } from "zod";
import type { HeadRef, IngestBundle } from "./types";

// A short HEAD cache keeps a repeat ingest local; GitHub's refs endpoint costs ~500 ms per call.
export const CACHE_ROOT = join(process.cwd(), "cache");
export const HEAD_TTL_MS = 5 * 60 * 1000;

const sourceFileSchema = z.object({
  path: z.string(),
  lang: z.string(),
  content: z.string(),
  lines: z.number().int().nonnegative(),
  size: z.number().int().nonnegative(),
  score: z.number(),
});

const bundleSchema = z.object({
  meta: repoMetaSchema,
  files: z.array(sourceFileSchema),
  edges: z.array(importEdgeSchema),
});

const headCacheSchema = z.object({
  sha: z.string(),
  branch: z.string(),
  resolvedAt: z.number(),
});

function safeSegment(value: string): string {
  return value.replace(/[^A-Za-z0-9._-]/g, "_");
}

export function cacheDir(owner: string, repo: string, sha: string): string {
  return join(CACHE_ROOT, `${safeSegment(owner)}__${safeSegment(repo)}`, safeSegment(sha));
}

function cacheFile(owner: string, repo: string, sha: string): string {
  return join(cacheDir(owner, repo, sha), "files.json");
}

function headFile(owner: string, repo: string): string {
  return join(CACHE_ROOT, `${safeSegment(owner)}__${safeSegment(repo)}`, "head.json");
}

export async function readHeadCache(owner: string, repo: string, ttlMs = HEAD_TTL_MS): Promise<HeadRef | null> {
  try {
    const raw = await readFile(headFile(owner, repo), "utf8");
    const parsed = headCacheSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    if (Date.now() - parsed.data.resolvedAt > ttlMs) return null;
    return { sha: parsed.data.sha, branch: parsed.data.branch };
  } catch {
    return null;
  }
}

export async function writeHeadCache(owner: string, repo: string, head: HeadRef): Promise<void> {
  const dir = join(CACHE_ROOT, `${safeSegment(owner)}__${safeSegment(repo)}`);
  await mkdir(dir, { recursive: true });
  await writeFile(headFile(owner, repo), JSON.stringify({ ...head, resolvedAt: Date.now() }), "utf8");
}

export async function readCache(owner: string, repo: string, sha: string): Promise<IngestBundle | null> {
  try {
    const raw = await readFile(cacheFile(owner, repo, sha), "utf8");
    const parsed = bundleSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    return {
      meta: parsed.data.meta as RepoMeta,
      files: parsed.data.files as SourceFile[],
      edges: parsed.data.edges as ImportEdge[],
    };
  } catch {
    return null;
  }
}

export async function writeCache(owner: string, repo: string, sha: string, bundle: IngestBundle): Promise<void> {
  const dir = cacheDir(owner, repo, sha);
  await mkdir(dir, { recursive: true });
  await writeFile(cacheFile(owner, repo, sha), JSON.stringify(bundle), "utf8");
}
