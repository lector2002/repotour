import { access, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import {
  fileSummarySchema,
  importEdgeSchema,
  nexusEventSchema,
  repoMetaSchema,
  sourceFileSchema,
  tourSpecSchema,
  type FileSummary,
  type NexusEvent,
  type RepoMeta,
  type SourceFile,
  type TourSpec,
} from "@/contracts";
import { CACHE_ROOT, cacheDir } from "@/server/ingest";

const summariesSchema = z.object({ summaries: z.array(fileSummarySchema) });
const eventsSchema = z.object({ events: z.array(nexusEventSchema) });
const bundleSchema = z.object({
  meta: repoMetaSchema,
  files: z.array(sourceFileSchema),
  edges: z.array(importEdgeSchema),
});

function fileIn(owner: string, repo: string, sha: string, name: string): string {
  return join(cacheDir(owner, repo, sha), name);
}

export function tourFile(owner: string, repo: string, sha: string): string {
  return fileIn(owner, repo, sha, "tour.json");
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function readSummaries(owner: string, repo: string, sha: string): Promise<FileSummary[] | null> {
  try {
    const value = parseJson(await readFile(fileIn(owner, repo, sha, "summaries.json"), "utf8"));
    const wrapped = summariesSchema.safeParse(value);
    if (wrapped.success) return wrapped.data.summaries;
    const bare = z.array(fileSummarySchema).safeParse(value);
    return bare.success ? bare.data : null;
  } catch {
    return null;
  }
}

export async function writeSummaries(owner: string, repo: string, sha: string, summaries: FileSummary[]): Promise<void> {
  await mkdir(cacheDir(owner, repo, sha), { recursive: true });
  await writeFile(fileIn(owner, repo, sha, "summaries.json"), JSON.stringify({ summaries }), "utf8");
}

export async function readEvents(owner: string, repo: string, sha: string): Promise<NexusEvent[]> {
  try {
    const value = parseJson(await readFile(fileIn(owner, repo, sha, "events.json"), "utf8"));
    const wrapped = eventsSchema.safeParse(value);
    if (wrapped.success) return wrapped.data.events;
    const bare = z.array(nexusEventSchema).safeParse(value);
    return bare.success ? bare.data : [];
  } catch {
    return [];
  }
}

export async function writeEvents(owner: string, repo: string, sha: string, events: NexusEvent[]): Promise<void> {
  await mkdir(cacheDir(owner, repo, sha), { recursive: true });
  await writeFile(fileIn(owner, repo, sha, "events.json"), JSON.stringify({ events }), "utf8");
}

export async function hasTour(owner: string, repo: string, sha: string): Promise<boolean> {
  try {
    await access(tourFile(owner, repo, sha));
    return true;
  } catch {
    return false;
  }
}

export async function readTour(owner: string, repo: string, sha: string): Promise<TourSpec | null> {
  try {
    const value = parseJson(await readFile(tourFile(owner, repo, sha), "utf8"));
    const parsed = tourSpecSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function writeTour(owner: string, repo: string, sha: string, spec: TourSpec): Promise<void> {
  await mkdir(cacheDir(owner, repo, sha), { recursive: true });
  await writeFile(tourFile(owner, repo, sha), JSON.stringify(spec), "utf8");
}

function safeSegment(value: string): string {
  return value.replace(/[^A-Za-z0-9._-]/g, "_");
}

export async function latestTourSha(owner: string, repo: string): Promise<string | null> {
  try {
    const entries = await readdir(join(CACHE_ROOT, `${safeSegment(owner)}__${safeSegment(repo)}`), { withFileTypes: true });
    const shas = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    let best: string | null = null;
    let bestAt = -1;
    for (const sha of shas) {
      const spec = await readTour(owner, repo, sha);
      const at = spec?.meta.fetchedAt ?? -1;
      if (at > bestAt) {
        best = sha;
        bestAt = at;
      }
    }
    return best;
  } catch {
    return null;
  }
}

export async function readTourBundle(owner: string, repo: string, sha: string): Promise<{ meta: RepoMeta; files: SourceFile[] } | null> {
  try {
    const raw = parseJson(await readFile(join(cacheDir(owner, repo, sha), "files.json"), "utf8"));
    const parsed = bundleSchema.safeParse(raw);
    if (!parsed.success) return null;
    return { meta: parsed.data.meta, files: parsed.data.files };
  } catch {
    return null;
  }
}
