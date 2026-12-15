import { randomUUID } from "node:crypto";
import type { FileSummary, ImportEdge, NexusEvent, RepoMeta, SourceFile } from "@/contracts";
import { ingestLocal, ingestRepo } from "@/server/ingest";
import { summarizeFiles } from "./fileSummaries";
import { acquireJob, type Job } from "./jobs";
import { hasTour, readEvents, readSummaries, writeEvents, writeSummaries } from "./store";

export type AnalysisSource = { kind: "github"; owner: string; repo: string } | { kind: "local"; name: string };

export type AnalysisContext = {
  meta: RepoMeta;
  files: SourceFile[];
  edges: ImportEdge[];
  summaries: FileSummary[];
  emit: (event: NexusEvent) => void;
  progress: (message: string, done: number, total: number) => void;
};

const REPLAY_GAP_MS = 15;
const MAX_REPLAY_EVENTS = 300;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sourceKey(source: AnalysisSource): string {
  return source.kind === "github" ? `${source.owner}/${source.repo}` : `local/${source.name}`;
}

function ingestEvent(label: string, ms: number, startedAt: number): NexusEvent {
  return {
    id: randomUUID(),
    stage: "ingest",
    label,
    status: "done",
    ms: Math.max(0, Math.round(ms)),
    startedAt,
    recorded: false,
  };
}

function ingestEvents(messages: Array<{ text: string; at: number }>, fileCount: number): NexusEvent[] {
  const first = messages[0]?.at ?? Date.now();
  const end = messages[messages.length - 1]?.at ?? first;
  const cacheHit = messages.find((item) => item.text.startsWith("Cache hit"));
  if (cacheHit) return [ingestEvent(cacheHit.text, end - first, first)];

  const download = messages.find((item) => item.text.startsWith("Downloading"));
  const build = messages.find((item) => item.text.startsWith("Building import graph") || item.text.startsWith("Ranking"));
  const resolveEnd = download?.at ?? build?.at ?? end;
  const downloadEnd = build?.at ?? end;
  return [
    ingestEvent("Resolve HEAD", resolveEnd - first, first),
    ingestEvent("Download tarball", download ? downloadEnd - download.at : 0, download?.at ?? resolveEnd),
    ingestEvent(`Filter + rank ${fileCount} files`, Math.max(0, end - downloadEnd), downloadEnd),
  ];
}

async function replay(job: Job, meta: RepoMeta): Promise<void> {
  const stored = await readEvents(meta.owner, meta.repo, meta.sha);
  const settled = stored.filter((event) => event.status !== "running" && event.status !== "retry");
  const events = settled.slice(0, MAX_REPLAY_EVENTS).map((event) => ({ ...event, recorded: true }));
  if (events.length === 0) {
    events.push({ ...ingestEvent("Cached analysis", 0, Date.now()), recorded: true });
  }
  for (const [index, event] of events.entries()) {
    job.publish({ type: "nexus", event });
    job.publish({ type: "progress", message: "Replaying recorded run", done: index + 1, total: events.length });
    await wait(REPLAY_GAP_MS);
  }
  job.finish(meta.sha);
}

async function runJob(job: Job, source: AnalysisSource): Promise<void> {
  const messages: Array<{ text: string; at: number }> = [];
  const onProgress = (text: string) => messages.push({ text, at: Date.now() });

  const result =
    source.kind === "github"
      ? await ingestRepo(source.owner, source.repo, { onProgress })
      : await ingestLocal(source.name, { onProgress });

  const { owner, repo, sha } = result.meta;
  if (await hasTour(owner, repo, sha)) {
    await replay(job, result.meta);
    return;
  }
  const storedSummaries = await readSummaries(owner, repo, sha);
  if (storedSummaries) {
    await replay(job, result.meta);
    return;
  }

  const events: NexusEvent[] = [];
  const emit = (event: NexusEvent) => {
    events.push(event);
    job.publish({ type: "nexus", event });
  };
  const progress = (message: string, done: number, total: number) => {
    job.publish({ type: "progress", message, done, total });
  };

  for (const event of ingestEvents(messages, result.files.length)) emit(event);

  progress(`Summarizing ${result.files.length} files`, 0, result.files.length);
  const summaries = await summarizeFiles({
    files: result.files,
    onEvent: emit,
    onProgress: (done, total, filePath) => progress(filePath, done, total),
  });

  await writeSummaries(owner, repo, sha, summaries);

  const ctx: AnalysisContext = { meta: result.meta, files: result.files, edges: result.edges, summaries, emit, progress };
  await runHardStages(ctx);

  await writeEvents(owner, repo, sha, events);
  job.finish(sha);
}

export async function runHardStages(ctx: AnalysisContext): Promise<void> {
  void ctx;
  // next: architecture, flows, tour
}

export function startAnalysis(source: AnalysisSource): Job {
  const { job, created } = acquireJob(sourceKey(source));
  if (created) {
    runJob(job, source).catch(() => {
      job.fail("Analysis failed. Try again.");
    });
  }
  return job;
}
