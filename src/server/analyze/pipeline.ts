import { randomUUID } from "node:crypto";
import type { FileSummary, ImportEdge, NexusEvent, RepoMeta, SourceFile, TourSpec, TourStep } from "@/contracts";
import { ingestLocal, ingestRepo } from "@/server/ingest";
import { NexusApiError, friendlyApiMessage } from "@/server/nexus/client";
import { runArchitecture } from "./architecture";
import { narrateSteps } from "./depth";
import { summarizeFiles } from "./fileSummaries";
import { runFlows } from "./flows";
import { acquireJob, releaseJob, type Job } from "./jobs";
import { hasTour, readEvents, writeEvents, writeSummaries, writeTour } from "./store";
import { runTourScript } from "./tourScript";
import { validateSpec } from "./validateSpec";

export type AnalysisSource = { kind: "github"; owner: string; repo: string } | { kind: "local"; name: string };

export type AnalysisContext = {
  meta: RepoMeta;
  files: SourceFile[];
  edges: ImportEdge[];
  summaries: FileSummary[];
  emit: (event: NexusEvent) => void;
  progress: (message: string, done: number, total: number) => void;
};

const REPLAY_TOTAL_MS = 5000;
const REPLAY_MIN_GAP_MS = 4;
const REPLAY_MAX_GAP_MS = 40;
const MAX_FALLBACK_SHARE = 0.2;
const KEY_FILES = 60;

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

export function settledEvents(stored: NexusEvent[]): NexusEvent[] {
  const byId = new Map<string, NexusEvent>();
  for (const event of stored) {
    if (event.status === "running" || event.status === "retry") continue;
    byId.set(event.id, event);
  }
  return [...byId.values()];
}

export function replayGap(count: number): number {
  if (count <= 0) return REPLAY_MIN_GAP_MS;
  const gap = Math.round(REPLAY_TOTAL_MS / count);
  return Math.min(REPLAY_MAX_GAP_MS, Math.max(REPLAY_MIN_GAP_MS, gap));
}

export async function publishReplay(
  events: NexusEvent[],
  onEvent: (event: NexusEvent, index: number, total: number) => void,
  gapMs: number,
): Promise<void> {
  for (const [index, event] of events.entries()) {
    onEvent(event, index, events.length);
    if (index < events.length - 1) await wait(gapMs);
  }
}

export async function replay(job: Job, meta: RepoMeta): Promise<void> {
  const stored = await readEvents(meta.owner, meta.repo, meta.sha);
  const events = settledEvents(stored).map((event) => ({ ...event, recorded: true }));
  if (events.length === 0) {
    events.push({ ...ingestEvent("Cached analysis", 0, Date.now()), recorded: true });
  }
  await publishReplay(
    events,
    (event, index, total) => {
      job.publish({ type: "nexus", event });
      job.publish({ type: "progress", message: "Replaying recorded run", done: index + 1, total });
    },
    replayGap(events.length),
  );
  job.finish(meta.sha);
}

async function runJob(job: Job, source: AnalysisSource): Promise<void> {
  const messages: Array<{ text: string; at: number }> = [];
  const onProgress = (text: string) => {
    messages.push({ text, at: Date.now() });
    job.touch();
  };

  const result =
    source.kind === "github"
      ? await ingestRepo(source.owner, source.repo, { onProgress })
      : await ingestLocal(source.name, { onProgress });

  const { owner, repo, sha } = result.meta;
  if (await hasTour(owner, repo, sha)) {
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
  const { summaries, fallbackCount } = await summarizeFiles({
    files: result.files,
    onEvent: emit,
    onProgress: (done, total, filePath) => progress(filePath, done, total),
  });

  if (fallbackCount > summaries.length * MAX_FALLBACK_SHARE) {
    throw new Error(
      `${fallbackCount} of ${summaries.length} file summaries could not be produced. Not saving a broken run; try again.`,
    );
  }

  const ctx: AnalysisContext = { meta: result.meta, files: result.files, edges: result.edges, summaries, emit, progress };
  const spec = await runHardStages(ctx);

  await writeSummaries(owner, repo, sha, summaries);
  await writeTour(owner, repo, sha, spec);
  await writeEvents(owner, repo, sha, events);
  job.finish(sha);
}

function readmeOf(ctx: AnalysisContext): string | null {
  const file = ctx.files.find((entry) => entry.path.toLowerCase().startsWith("readme"));
  return file?.content ?? null;
}

function keyFiles(ctx: AnalysisContext): FileSummary[] {
  const scoreOf = new Map(ctx.files.map((file) => [file.path, file.score]));
  return [...ctx.summaries]
    .sort((a, b) => (scoreOf.get(b.path) ?? 0) - (scoreOf.get(a.path) ?? 0))
    .slice(0, KEY_FILES);
}

async function callTourStage(
  ctx: AnalysisContext,
  overview: string,
  modules: { id: string; name: string; description: string; files: string[] }[],
  flows: Awaited<ReturnType<typeof runFlows>>,
): Promise<TourStep[]> {
  try {
    const script = await runTourScript({
      overview,
      modules,
      flows,
      files: ctx.files,
      summaries: ctx.summaries,
      onEvent: ctx.emit,
    });
    return validateSpec({
      meta: ctx.meta,
      overview,
      modules,
      flows,
      steps: script.steps.map((step) => ({
        ...step,
        narration: { beginner: "", developer: step.narration, expert: "" },
      })),
      files: ctx.files,
      summaries: ctx.summaries,
      edges: ctx.edges,
    }).steps;
  } catch (error) {
    if (error instanceof NexusApiError) throw error;
    if (error instanceof Error && error.message.includes("at least 3")) {
      const retry = await runTourScript({
        overview,
        modules,
        flows,
        files: ctx.files,
        summaries: ctx.summaries,
        onEvent: ctx.emit,
      });
      const repaired = validateSpec({
        meta: ctx.meta,
        overview,
        modules,
        flows,
        steps: retry.steps.map((step) => ({
          ...step,
          narration: { beginner: "", developer: step.narration, expert: "" },
        })),
        files: ctx.files,
        summaries: ctx.summaries,
        edges: ctx.edges,
      });
      return repaired.steps;
    }
    throw error;
  }
}

export async function runHardStages(ctx: AnalysisContext): Promise<TourSpec> {
  const architecture = await runArchitecture({
    repoName: `${ctx.meta.owner}/${ctx.meta.repo}`,
    readme: readmeOf(ctx),
    files: ctx.files,
    summaries: ctx.summaries,
    edges: ctx.edges,
    onEvent: ctx.emit,
  });

  const flows = await runFlows({
    overview: architecture.overview,
    modules: architecture.modules,
    keyFiles: keyFiles(ctx),
    onEvent: ctx.emit,
  });

  const steps = await callTourStage(ctx, architecture.overview, architecture.modules, flows);

  const contentOf = new Map(ctx.files.map((file) => [file.path, file]));
  ctx.progress("Writing narration at two depths", 0, steps.length);
  const narrated = await narrateSteps(
    steps,
    (path) => contentOf.get(path) ?? null,
    ctx.emit,
  );

  return validateSpec({
    meta: ctx.meta,
    overview: architecture.overview,
    modules: architecture.modules,
    flows,
    steps: narrated,
    files: ctx.files,
    summaries: ctx.summaries,
    edges: ctx.edges,
  });
}

export function startAnalysis(source: AnalysisSource): Job {
  const { job, created } = acquireJob(sourceKey(source));
  if (created) {
    runJob(job, source)
      .catch((error: unknown) => {
        if (error instanceof NexusApiError) {
          job.fail(friendlyApiMessage(error));
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        job.fail(message || "Analysis failed. Try again.");
      })
      .finally(() => releaseJob(job));
  }
  return job;
}
