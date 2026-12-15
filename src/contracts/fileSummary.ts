import { z } from "zod";

export const fileRoleSchema = z.enum([
  "entry",
  "core",
  "route",
  "model",
  "util",
  "config",
  "test",
  "docs",
  "build",
  "other",
]);

export const fileSymbolSchema = z.object({
  name: z.string(),
  kind: z.string(),
  line: z.number().int().positive(),
});

export const fileSummarySchema = z.object({
  path: z.string(),
  role: fileRoleSchema,
  summary: z.string().max(200),
  symbols: z.array(fileSymbolSchema),
});

export type FileRole = z.infer<typeof fileRoleSchema>;
export type FileSymbol = z.infer<typeof fileSymbolSchema>;
export type FileSummary = z.infer<typeof fileSummarySchema>;
