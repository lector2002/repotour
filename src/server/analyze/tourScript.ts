import { z } from "zod";
import type { FileSummary, NexusEvent, SourceFile } from "@/contracts";
import { extractSymbols } from "@/server/ingest";
import { callJson } from "@/server/nexus/client";
import type { ArchitectureResult } from "./architecture";
import type { FlowsResult } from "./flows";

export type TourScriptResult = {
  steps: {
    id: string;
    title: string;
    moduleId: string;
    file: string;
    symbol?: string;
    lines: [number, number];
    narration: string;
  }[];
};

export type TourScriptInput = {
  overview: string;
  modules: ArchitectureResult["modules"];
  flows: FlowsResult;
  files: SourceFile[];
  summaries: FileSummary[];
  onEvent?: (event: NexusEvent) => void;
};

const SYSTEM = [
  "You write the script for a guided tour of a codebase, for a developer reading it.",
  "Answer with JSON only, no prose.",
  "Use only module ids and file paths that appear in the input.",
  "Speak to the reader in the second person (\"you\").",
].join(" ");

const MAX_FILES = 30;
const MAX_EXCERPT_LINES = 60;
const MAX_SYMBOLS = 3;

export const tourScriptReplySchema = z.object({
  steps: z
    .array(
      z.object({
        id: z.string().min(1),
        title: z.string().min(3),
        moduleId: z.string().min(2),
        file: z.string().min(1),
        symbol: z.string().optional(),
        lines: z.tuple([z.number().int().positive(), z.number().int().positive()]),
        narration: z.string().min(20),
      }),
    )
    .min(8)
    .max(14),
});

function excerpt(file: SourceFile, startLine: number, endLine: number, budget = MAX_EXCERPT_LINES): string[] {
  const lines = file.content.split("\n");
  const from = Math.max(1, startLine);
  const to = Math.min(lines.length, endLine);
  const out: string[] = [];
  for (let line = from; line <= to && out.length < budget; line += 1) {
    out.push(`${line}| ${lines[line - 1] ?? ""}`);
  }
  return out;
}

export function symbolExcerpts(file: SourceFile): string[] {
  const symbols = extractSymbols(file.content, file.path).slice(0, MAX_SYMBOLS);
  if (symbols.length === 0) {
    return [`(no symbols detected; first lines)\n${excerpt(file, 1, 60).join("\n")}`];
  }

  const blocks: string[] = [];
  let budget = MAX_EXCERPT_LINES;
  for (const symbol of symbols) {
    if (budget <= 0) break;
    const end = Math.min(symbol.endLine, symbol.line + budget - 1);
    const body = excerpt(file, symbol.line, end, budget);
    if (body.length === 0) continue;
    blocks.push(`${symbol.name} (${symbol.kind}, lines ${symbol.line}-${end})\n${body.join("\n")}`);
    budget -= body.length;
  }
  return blocks;
}

export function buildTourPrompt(input: TourScriptInput): string {
  const summaryByPath = new Map(input.summaries.map((summary) => [summary.path, summary]));
  const ranked = [...input.files]
    .filter((file) => summaryByPath.has(file.path))
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_FILES);

  const moduleLines = input.modules
    .map((module) => `- ${module.id}: ${module.name}. ${module.description}`)
    .join("\n");
  const flowLines = input.flows
    .map((flow) => `- ${flow.title}: ${flow.summary} (${flow.steps.map((step) => step.file).join(" -> ")})`)
    .join("\n");

  const fileBlocks = ranked.map((file) => {
    const summary = summaryByPath.get(file.path);
    const header = `${file.path} [${summary?.role ?? "other"}] ${summary?.summary ?? ""}`;
    return [header, symbolExcerpts(file).join("\n\n")].join("\n");
  });

  return [
    "Repository overview:",
    input.overview,
    "",
    "Modules:",
    moduleLines,
    "",
    "Flows:",
    flowLines,
    "",
    "Top files with numbered source excerpts (line| code):",
    fileBlocks.join("\n\n"),
    "",
    "Task: write a tour of 8 to 14 steps that tells one story.",
    "Rules:",
    "- Start with the big picture (README or the entry point), follow the main flow through the code, end with a wrap-up step.",
    "- steps[].id: short unique slug.",
    "- steps[].title: 3-7 words.",
    "- steps[].moduleId: one of the module ids above.",
    "- steps[].file: a real path from the input.",
    "- steps[].symbol: optional, the name of a symbol in that file when you focus on it.",
    "- steps[].lines: [start, end] inside that file, at most 40 lines.",
    "- steps[].narration: 2-4 sentences, developer level, second person.",
    "- Keep the JSON compact: no line breaks inside strings.",
  ].join("\n");
}

export async function runTourScript(input: TourScriptInput): Promise<TourScriptResult> {
  const reply = await callJson({
    stage: "tour",
    label: "tour",
    system: SYSTEM,
    user: buildTourPrompt(input),
    schema: tourScriptReplySchema,
    schemaName: "tour_script",
    reasoningEffort: "high",
    maxTokens: 24000,
    onEvent: input.onEvent,
  });
  return { steps: reply.steps };
}
