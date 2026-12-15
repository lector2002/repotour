import { z } from "zod";
import type { NexusEvent, SourceFile, TourSpec } from "@/contracts";
import { callJson } from "@/server/nexus/client";
import { buildAskPrompt, pickContextFiles, type AskDepth, type AskInput } from "./context";
import { repairRefs, type AskRef } from "./refs";

export const askRequestSchema = z.object({
  owner: z.string().min(1).max(120),
  repo: z.string().min(1).max(120),
  stepId: z.string().min(1).max(120),
  question: z.string().trim().min(3).max(500),
  depth: z.enum(["beginner", "developer", "expert"]),
});

export type AskRequest = z.infer<typeof askRequestSchema>;

export const askReplySchema = z.object({
  answer: z.string().min(20),
  refs: z
    .array(
      z.object({
        file: z.string().min(1),
        lines: z.tuple([z.number().int(), z.number().int()]),
        why: z.string(),
      }),
    )
    .min(1)
    .max(4),
});

export type AskResult = { answer: string; refs: AskRef[]; event: NexusEvent | null };

const SYSTEM = [
  "You answer one question about a step of a guided code tour.",
  "Answer with JSON only, no prose.",
  "Use only file paths that appear in the input.",
  "Speak to the reader in the second person.",
].join(" ");

const MAX_TOKENS = 3000;

export async function answerQuestion(input: {
  spec: TourSpec;
  files: SourceFile[];
  stepId: string;
  question: string;
  depth: AskDepth;
}): Promise<AskResult | null> {
  const step = input.spec.steps.find((entry) => entry.id === input.stepId);
  if (!step) return null;

  const askInput: AskInput = {
    spec: input.spec,
    files: input.files,
    step,
    question: input.question,
    depth: input.depth,
  };
  const context = pickContextFiles(askInput);

  let event: NexusEvent | null = null;
  const reply = await callJson({
    stage: "ask",
    label: step.title,
    system: SYSTEM,
    user: buildAskPrompt(askInput, context),
    schema: askReplySchema,
    schemaName: "ask_answer",
    reasoningEffort: "medium",
    maxTokens: MAX_TOKENS,
    onEvent: (next) => {
      if (next.status === "done") event = next;
    },
  });

  const files = new Map(context.map((file) => [file.path, file]));
  const refs = repairRefs(reply.refs, files);
  const fallback: AskRef[] = [{ file: step.file, lines: step.lines, why: "the lines this step walks through" }];
  const stepFile = context.find((file) => file.path === step.file);

  return {
    answer: reply.answer.trim(),
    refs: refs.length > 0 ? refs : stepFile ? fallback : [],
    event,
  };
}
