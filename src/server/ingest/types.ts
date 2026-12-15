import type { ImportEdge, RepoMeta, SourceFile } from "@/contracts";

export type ProgressFn = (msg: string) => void;

export type IngestOptions = {
  onProgress?: ProgressFn;
};

export type SourceCandidate = {
  path: string;
  content: string;
  size: number;
};

export type IngestBundle = {
  meta: RepoMeta;
  files: SourceFile[];
  edges: ImportEdge[];
};

export type IngestResult = IngestBundle & { cached: boolean };

export type HeadRef = { sha: string; branch: string };
