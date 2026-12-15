import type { FileSummary, SourceFile, TourSpec, TourStep } from "@/contracts";

export type AskDepth = "beginner" | "developer" | "expert";

export type AskInput = {
  spec: TourSpec;
  files: SourceFile[];
  step: TourStep;
  question: string;
  depth: AskDepth;
};

export const MAX_CONTEXT_FILES = 4;
export const MAX_CONTEXT_LINES = 250;
const MAX_MODULE_SUMMARIES = 24;

const STOP_WORDS = new Set([
  "about",
  "after",
  "again",
  "also",
  "because",
  "been",
  "before",
  "being",
  "between",
  "could",
  "does",
  "doing",
  "down",
  "each",
  "from",
  "have",
  "here",
  "into",
  "just",
  "like",
  "make",
  "many",
  "more",
  "most",
  "much",
  "must",
  "need",
  "only",
  "other",
  "over",
  "same",
  "should",
  "some",
  "such",
  "than",
  "that",
  "their",
  "them",
  "then",
  "there",
  "these",
  "they",
  "this",
  "those",
  "through",
  "under",
  "used",
  "very",
  "want",
  "what",
  "when",
  "where",
  "which",
  "while",
  "will",
  "with",
  "work",
  "would",
  "your",
]);

export function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3 && !STOP_WORDS.has(word));
}

function numbered(file: SourceFile, focus: [number, number] | null): string {
  const all = file.content.split("\n");
  const from = focus && focus[1] > MAX_CONTEXT_LINES ? Math.max(1, focus[0] - 40) : 1;
  const to = Math.min(all.length, from + MAX_CONTEXT_LINES - 1);
  const out: string[] = [];
  for (let line = from; line <= to; line += 1) out.push(`${line}| ${all[line - 1] ?? ""}`);
  return out.join("\n");
}

export function pickContextFiles(input: AskInput): SourceFile[] {
  const { spec, files, step, question } = input;
  const byPath = new Map(files.map((file) => [file.path, file]));
  const module = spec.modules.find((entry) => entry.id === step.moduleId);
  const summaryByPath = new Map(spec.files.map((entry) => [entry.path, entry]));
  const asked = new Set(words(question));

  const picked: SourceFile[] = [];
  const seen = new Set<string>();
  const push = (path: string) => {
    if (seen.has(path) || picked.length >= MAX_CONTEXT_FILES) return;
    const file = byPath.get(path);
    if (!file) return;
    seen.add(path);
    picked.push(file);
  };

  push(step.file);

  const ranked = (module?.files ?? [])
    .filter((path) => path !== step.file)
    .map((path) => ({ path, score: relevance(path, summaryByPath.get(path), asked) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));

  for (const entry of ranked) push(entry.path);
  for (const path of module?.files ?? []) push(path);

  return picked;
}

function relevance(path: string, summary: FileSummary | undefined, asked: Set<string>): number {
  const haystack = new Set([...words(path), ...words(summary?.summary ?? "")]);
  let score = 0;
  for (const word of asked) if (haystack.has(word)) score += 1;
  if (summary?.role === "entry" || summary?.role === "core") score += 0.5;
  return score;
}

export function buildAskPrompt(input: AskInput, context: SourceFile[]): string {
  const { spec, step, question, depth } = input;
  const module = spec.modules.find((entry) => entry.id === step.moduleId);
  const summaryByPath = new Map(spec.files.map((entry) => [entry.path, entry]));
  const stepFile = context.find((file) => file.path === step.file);

  const moduleFiles = (module?.files ?? [])
    .slice(0, MAX_MODULE_SUMMARIES)
    .map((path) => {
      const summary = summaryByPath.get(path);
      return `- ${path} [${summary?.role ?? "other"}] ${summary?.summary ?? "(no summary)"}`;
    })
    .join("\n");

  const blocks = context.map((file) => {
    const summary = summaryByPath.get(file.path);
    const isStepFile = file.path === step.file;
    const header = [
      `${file.path} [${summary?.role ?? "other"}]`,
      summary?.summary ?? "",
      isStepFile ? `(highlighted lines ${step.lines[0]}-${step.lines[1]})` : "",
    ]
      .filter(Boolean)
      .join(" ");
    return `${header}\n${numbered(file, isStepFile ? step.lines : null)}`;
  });

  return [
    "Repository overview:",
    spec.overview,
    "",
    `Current step: ${step.title}`,
    `Module: ${module?.name ?? step.moduleId} (${step.moduleId})`,
    module?.description ?? "",
    "",
    "Narration at the requested depth:",
    step.narration[depth] || step.narration.developer,
    "",
    stepFile ? `Step file and highlighted lines: ${step.file}:${step.lines[0]}-${step.lines[1]}` : "",
    "",
    `Files in this module:\n${moduleFiles}`,
    "",
    "Source (line| code):",
    blocks.join("\n\n"),
    "",
    `Question: ${question}`,
    "",
    "Task: answer the question about this step of the tour.",
    "Rules:",
    `- Match the ${depth} depth.`,
    "- answer: plain text, 2-6 sentences, no markdown, no code fences.",
    "- refs: 1-4 entries pointing at real files above, with the lines that support the answer.",
    "- refs[].why: one short clause on what those lines show.",
  ].join("\n");
}
