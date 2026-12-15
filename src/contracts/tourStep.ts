import { z } from "zod";

export const lineRangeSchema = z.tuple([z.number().int().positive(), z.number().int().positive()]);

export const narrationSchema = z.object({
  beginner: z.string(),
  developer: z.string(),
  expert: z.string(),
});

export const stepEdgeSchema = z.object({
  from: z.string(),
  to: z.string(),
});

export const tourStepSchema = z.object({
  id: z.string(),
  title: z.string(),
  moduleId: z.string(),
  file: z.string(),
  lines: lineRangeSchema,
  symbol: z.string().optional(),
  narration: narrationSchema,
  edge: stepEdgeSchema.optional(),
});

export type LineRange = z.infer<typeof lineRangeSchema>;
export type Narration = z.infer<typeof narrationSchema>;
export type TourStep = z.infer<typeof tourStepSchema>;
