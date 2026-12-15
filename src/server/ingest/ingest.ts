import type { ImportEdge, RepoMeta, SourceFile } from "@/contracts";
import { readCache, readHeadCache, writeCache, writeHeadCache } from "./cache";
import { downloadTarball } from "./tarball";
import { resolveHead } from "./head";
import { buildImportGraph } from "./imports";
import { readLocalSource } from "./local";
import { languageForPath } from "./languages";
import { MAX_RANKED_FILES, rankFiles, topRanked } from "./rank";
import { countLines } from "./text";
import type { IngestBundle, IngestOptions, IngestResult, SourceCandidate } from "./types";

function toContentMap(files: SourceCandidate[]): Map<string, string> {
  return new Map(files.map((file) => [file.path, file.content]));
}

function toSourceFiles(files: SourceCandidate[], scores: Map<string, number>): SourceFile[] {
  return files.map((file) => ({
    path: file.path,
    lang: languageForPath(file.path) ?? "text",
    content: file.content,
    lines: countLines(file.content),
    size: file.size,
    score: scores.get(file.path) ?? 0,
  }));
}

function trimEdges(edges: ImportEdge[], kept: Set<string>): ImportEdge[] {
  return edges.filter((edge) => kept.has(edge.from) && kept.has(edge.to));
}

export function assembleBundle(
  meta: RepoMeta,
  candidates: SourceCandidate[],
  edges: ImportEdge[],
): IngestBundle {
  const content = toContentMap(candidates);
  const scores = rankFiles({ paths: candidates.map((file) => file.path), content, edges, repoName: meta.repo });
  const keptPaths = topRanked(scores, MAX_RANKED_FILES);
  const byPath = new Map(candidates.map((file) => [file.path, file]));
  const ranked = keptPaths
    .map((filePath) => byPath.get(filePath))
    .filter((file): file is SourceCandidate => Boolean(file));
  const files = toSourceFiles(ranked, scores);

  return {
    meta: { ...meta, fileCount: files.length, totalFiles: candidates.length },
    files,
    edges: trimEdges(edges, new Set(keptPaths)),
  };
}

function buildEdges(candidates: SourceCandidate[]): ImportEdge[] {
  const content = toContentMap(candidates);
  const goMod = content.get("go.mod") ?? null;
  return buildImportGraph({ paths: candidates.map((file) => file.path), content, goMod });
}

function baseMeta(owner: string, repo: string, sha: string, branch: string, source: RepoMeta["source"]): RepoMeta {
  return {
    source,
    owner,
    repo,
    sha,
    branch,
    fileCount: 0,
    totalFiles: 0,
    fetchedAt: Date.now(),
  };
}

export async function ingestRepo(owner: string, repo: string, options: IngestOptions = {}): Promise<IngestResult> {
  const { onProgress } = options;

  const recent = await readHeadCache(owner, repo);
  if (recent) {
    const cached = await readCache(owner, repo, recent.sha);
    if (cached) {
      onProgress?.(`Cache hit for ${owner}/${repo}@${recent.sha.slice(0, 7)}`);
      return { ...cached, cached: true };
    }
  }

  onProgress?.(`Resolving ${owner}/${repo}`);
  const head = await resolveHead(owner, repo);

  const cached = await readCache(owner, repo, head.sha);
  if (cached) {
    await writeHeadCache(owner, repo, head);
    onProgress?.(`Cache hit for ${owner}/${repo}@${head.sha.slice(0, 7)}`);
    return { ...cached, cached: true };
  }

  const candidates = await downloadTarball(owner, repo, head.sha, onProgress);
  onProgress?.(`Building import graph for ${candidates.length} files`);
  const edges = buildEdges(candidates);
  onProgress?.("Ranking files");
  const bundle = assembleBundle(baseMeta(owner, repo, head.sha, head.branch, "github"), candidates, edges);
  await writeCache(owner, repo, head.sha, bundle);
  await writeHeadCache(owner, repo, head);
  onProgress?.(`Cached ${bundle.files.length} files`);
  return { ...bundle, cached: false };
}

export async function ingestLocal(name: string, options: IngestOptions = {}): Promise<IngestResult> {
  if (name !== "self") throw new Error('Only "self" is supported for local ingest');
  const { onProgress } = options;
  const { files: candidates, sha } = await readLocalSource(onProgress);
  const cached = await readCache("local", "self", sha);
  if (cached) {
    onProgress?.("Cache hit for local/self");
    return { ...cached, cached: true };
  }
  onProgress?.("Building import graph");
  const edges = buildEdges(candidates);
  const bundle = assembleBundle(baseMeta("local", "self", sha, "local", "local"), candidates, edges);
  await writeCache("local", "self", sha, bundle);
  onProgress?.(`Cached ${bundle.files.length} files`);
  return { ...bundle, cached: false };
}
