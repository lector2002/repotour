import { z } from "zod";

export const sourceFileSchema = z.object({
  path: z.string(),
  lang: z.string(),
  content: z.string(),
  lines: z.number().int().nonnegative(),
  size: z.number().int().nonnegative(),
  score: z.number(),
});

export type SourceFile = z.infer<typeof sourceFileSchema>;
