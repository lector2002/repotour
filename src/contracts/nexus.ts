import { z } from "zod";

export const nexusStageSchema = z.enum([
  "ingest",
  "file",
  "architecture",
  "flows",
  "tour",
  "depth",
  "ask",
  "video",
]);

export const nexusStatusSchema = z.enum(["running", "done", "error", "retry"]);

export const analysisErrorKindSchema = z.enum([
  "cap",
  "not-found",
  "too-large",
  "empty",
  "github",
  "network",
  "other",
]);

export const nexusEventSchema = z.object({
  id: z.string(),
  stage: nexusStageSchema,
  label: z.string(),
  status: nexusStatusSchema,
  model: z.string().optional(),
  provider: z.string().optional(),
  promptTokens: z.number().int().nonnegative().optional(),
  completionTokens: z.number().int().nonnegative().optional(),
  ms: z.number().nonnegative().optional(),
  startedAt: z.number(),
  recorded: z.boolean().default(false),
  cached: z.boolean().optional(),
});

export type NexusStage = z.infer<typeof nexusStageSchema>;
export type NexusStatus = z.infer<typeof nexusStatusSchema>;
export type AnalysisErrorKind = z.infer<typeof analysisErrorKindSchema>;
export type NexusEvent = z.infer<typeof nexusEventSchema>;
