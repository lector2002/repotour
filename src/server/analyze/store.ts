import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { fileSummarySchema, nexusEventSchema, type FileSummary, type NexusEvent } from "@/contracts";
import { cacheDir } from "@/server/ingest";

const summariesSchema = z.object({ summaries: z.array(fileSummarySchema) });
const eventsSchema = z.object({ events: z.array(nexusEventSchema) });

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
