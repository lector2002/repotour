import { z } from "zod";
import type { FileSummary, NexusEvent } from "@/contracts";
import { callJson } from "@/server/nexus/client";
import type { ArchitectureResult } from "./architecture";

export type FlowsResult = { id: string; title: string; summary: string; steps: { moduleId: string; file: string; note: string }[] }[];

export type FlowsInput = {
  overview: string;
  modules: ArchitectureResult["modules"];
  keyFiles: FileSummary[];
  onEvent?: (event: NexusEvent) => void;
};

const SYSTEM = [
  "You trace how work moves through a codebase for a guided code tour.",
  "Answer with JSON only, no prose.",
  "Use only module ids and file paths that appear in the input.",
].join(" ");

const MAX_KEY_FILES = 60;
const MAX_STEPS = 7;

export const flowsReplySchema = z.object({
  flows: z
    .array(
      z.object({
        id: z.string().min(2),
        title: z.string().min(5),
        summary: z.string().min(10),
        steps: z
          .array(
            z.object({
              moduleId: z.string().min(2),
              file: z.string().min(1),
              note: z.string().min(3),
            }),
          )
          .min(3)
          .max(MAX_STEPS),
      }),
    )
    .min(2)
    .max(4),
});

export function buildFlowsPrompt(input: FlowsInput): string {
  const moduleLines = input.modules
    .map((module) => `- ${module.id}: ${module.name}. ${module.description}`)
    .join("\n");
  const fileLines = input.keyFiles
    .slice(0, MAX_KEY_FILES)
    .map((summary) => {
      const symbols = summary.symbols
        .slice(0, 5)
        .map((symbol) => `${symbol.name} (line ${symbol.line})`)
        .join(", ");
      return `- ${summary.path} [${summary.role}] ${summary.summary || "(no summary)"}${symbols ? ` | symbols: ${symbols}` : ""}`;
    })
    .join("\n");

  return [
    "Repository overview:",
    input.overview,
    "",
    "Modules:",
    moduleLines,
    "",
    "Key files (path, role, summary, symbols):",
    fileLines,
    "",
    "Task: describe 2 to 4 end-to-end flows through this codebase.",
    "Rules:",
    "- Each flow follows one piece of work from start to finish, e.g. \"What happens when a request comes in\".",
    "- steps: 3 to 7, in execution order.",
    "- steps[].moduleId: one of the module ids above.",
    "- steps[].file: a real path from the key files above.",
    "- steps[].note: one short sentence about what happens there.",
  ].join("\n");
}

export async function runFlows(input: FlowsInput): Promise<FlowsResult> {
  const reply = await callJson({
    stage: "flows",
    label: "flows",
    system: SYSTEM,
    user: buildFlowsPrompt(input),
    schema: flowsReplySchema,
    schemaName: "flows",
    reasoningEffort: "high",
    maxTokens: 16000,
    onEvent: input.onEvent,
  });
  return reply.flows;
}
