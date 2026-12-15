import { z } from "zod";
import type { NexusEvent, TourStep } from "@/contracts";
import { callJson } from "@/server/nexus/client";
import { mapLimit, type StopSignal } from "@/server/nexus/pool";

const CONCURRENCY = 8;

const SYSTEM = [
  "You explain one step of a guided code tour at two depths.",
  "Answer with JSON only, no prose.",
].join(" ");

export const depthReplySchema = z.object({
  beginner: z.string().min(20),
  expert: z.string().min(20),
});

export type DepthResult = { beginner: string; developer: string; expert: string };

export type DepthInput = {
  step: TourStep;
  file: { path: string; content: string } | null;
  onEvent?: (event: NexusEvent) => void;
};

const MAX_LINES = 40;

function codeBlock(input: DepthInput): string {
  if (!input.file) return "(source not available)";
  const lines = input.file.content.split("\n");
  const [start, end] = input.step.lines;
  const from = Math.max(1, Math.min(start, lines.length));
  const to = Math.min(lines.length, Math.max(from, Math.min(end, from + MAX_LINES - 1)));
  const picked: string[] = [];
  for (let line = from; line <= to; line += 1) picked.push(`${line}| ${lines[line - 1] ?? ""}`);
  return picked.join("\n");
}

export function buildDepthPrompt(input: DepthInput): string {
  const { step } = input;
  return [
    `Tour step title: ${step.title}`,
    `File: ${step.file}`,
    step.symbol ? `Focus symbol: ${step.symbol}` : "",
    `Lines: ${step.lines[0]}-${step.lines[1]}`,
    "",
    "Developer narration:",
    step.narration.developer,
    "",
    "Code:",
    codeBlock(input),
    "",
    "Task: write the same step at two depths.",
    "Rules:",
    "- beginner: an everyday analogy, no jargon, 2-3 sentences.",
    "- expert: name the pattern, one risk or trade-off, one thing to watch, 2-4 sentences.",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function narrateStep(input: DepthInput): Promise<DepthResult> {
  const reply = await callJson({
    stage: "depth",
    label: input.step.title,
    system: SYSTEM,
    user: buildDepthPrompt(input),
    schema: depthReplySchema,
    schemaName: "step_depth",
    reasoningEffort: "medium",
    maxTokens: 4000,
    onEvent: input.onEvent,
  });
  return { beginner: reply.beginner, developer: input.step.narration.developer, expert: reply.expert };
}

export async function narrateSteps(
  steps: TourStep[],
  fileOf: (path: string) => { path: string; content: string } | null,
  onEvent?: (event: NexusEvent) => void,
  signal: StopSignal = { stopped: false },
): Promise<TourStep[]> {
  return mapLimit(
    steps,
    CONCURRENCY,
    async (step) => {
      const narration = await narrateStep({ step, file: fileOf(step.file), onEvent });
      return { ...step, narration };
    },
    signal,
  );
}
