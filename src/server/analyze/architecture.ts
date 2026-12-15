import { z } from "zod";
import type { FileSummary, ImportEdge, NexusEvent, SourceFile } from "@/contracts";
import { callJson } from "@/server/nexus/client";

export type ArchitectureResult = {
  overview: string;
  modules: { id: string; name: string; description: string; files: string[] }[];
};

export type ArchitectureInput = {
  repoName: string;
  readme: string | null;
  files: SourceFile[];
  summaries: FileSummary[];
  edges: ImportEdge[];
  onEvent?: (event: NexusEvent) => void;
};

const SYSTEM = [
  "You are a senior architect mapping a repository for a guided code tour.",
  "Answer with JSON only, no prose.",
  "Use only file paths that appear in the input. Never invent paths.",
].join(" ");

const MAX_TREE_FILES = 400;
const MAX_TOP_EDGES = 40;
const MAX_README_CHARS = 3000;
const MAX_SUMMARY_LINES = 400;

export const architectureReplySchema = z.object({
  overview: z.string().min(40),
  modules: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "kebab-case id"),
        name: z.string().min(2),
        description: z.string().min(10),
        files: z.array(z.string()).min(1),
      }),
    )
    .min(4)
    .max(9),
});

export function directoryTree(paths: string[], limit = MAX_TREE_FILES): string {
  const sorted = [...paths].sort();
  const lines: string[] = [];
  let currentDir: string[] = [];
  for (const path of sorted.slice(0, limit)) {
    const segments = path.split("/");
    const dir = segments.slice(0, -1);
    let shared = 0;
    while (shared < dir.length && shared < currentDir.length && dir[shared] === currentDir[shared]) shared += 1;
    for (let level = shared; level < dir.length; level += 1) {
      lines.push(`${"  ".repeat(level)}${dir[level]}/`);
    }
    currentDir = dir;
    lines.push(`${"  ".repeat(dir.length)}${segments[segments.length - 1]}`);
  }
  if (sorted.length > limit) lines.push(`… ${sorted.length - limit} more files`);
  return lines.join("\n");
}

export function heaviestEdges(edges: ImportEdge[], limit = MAX_TOP_EDGES): ImportEdge[] {
  const counts = new Map<string, number>();
  for (const edge of edges) {
    if (edge.from === edge.to) continue;
    const key = `${edge.from}\u0000${edge.to}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([key, weight]) => {
      const [from, to] = key.split("\u0000");
      return { from: from ?? "", to: to ?? "", weight };
    })
    .filter((edge) => edge.from && edge.to)
    .map((edge) => ({ from: edge.from, to: edge.to }));
}

function summaryLines(summaries: FileSummary[], limit = MAX_SUMMARY_LINES): string {
  return summaries
    .slice(0, limit)
    .map((summary) => `${summary.path} | ${summary.role} | ${summary.summary || "(no summary)"}`)
    .join("\n");
}

export function buildArchitecturePrompt(input: ArchitectureInput): string {
  return [
    `Repository: ${input.repoName}`,
    "",
    input.readme ? `README (first ${MAX_README_CHARS} chars):\n${input.readme.slice(0, MAX_README_CHARS)}` : "README: (none)",
    "",
    `Directory tree of the ${input.files.length} ingested files:`,
    directoryTree(input.files.map((file) => file.path)),
    "",
    "Files with role and summary:",
    summaryLines(input.summaries),
    "",
    `Heaviest ${MAX_TOP_EDGES} import edges (from -> to):`,
    heaviestEdges(input.edges)
      .map((edge) => `${edge.from} -> ${edge.to}`)
      .join("\n"),
    "",
    "Task: describe the architecture and split the code into 4 to 9 modules.",
    "Rules:",
    "- overview: 3-4 plain sentences, what the repository is and how it is built. No file paths.",
    "- modules: 4 to 9; each covers one coherent area of the codebase.",
    "- modules[].id: kebab-case, stable, unique.",
    "- modules[].name: 2-3 words.",
    "- modules[].description: one sentence.",
    "- modules[].files: real paths from the input, at least one per module.",
    "- Every file you list must exist in the input; a file may appear in one module only.",
  ].join("\n");
}

export async function runArchitecture(input: ArchitectureInput): Promise<ArchitectureResult> {
  const reply = await callJson({
    stage: "architecture",
    label: "architecture",
    system: SYSTEM,
    user: buildArchitecturePrompt(input),
    schema: architectureReplySchema,
    schemaName: "architecture",
    reasoningEffort: "high",
    maxTokens: 24000,
    onEvent: input.onEvent,
  });
  return { overview: reply.overview, modules: reply.modules };
}
