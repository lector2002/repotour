import { z } from "zod";

export const flowStepSchema = z.object({
  moduleId: z.string(),
  file: z.string(),
  note: z.string(),
});

export const flowSchema = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string(),
  steps: z.array(flowStepSchema),
});

export type FlowStep = z.infer<typeof flowStepSchema>;
export type Flow = z.infer<typeof flowSchema>;
