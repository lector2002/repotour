import { z } from "zod";

export const importEdgeSchema = z.object({
  from: z.string(),
  to: z.string(),
});

export const moduleSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: z.string(),
  description: z.string(),
  files: z.array(z.string()),
});

export const moduleEdgeSchema = z.object({
  from: z.string(),
  to: z.string(),
  kind: z.enum(["import", "flow"]),
  weight: z.number(),
  label: z.string().optional(),
});

export type ImportEdge = z.infer<typeof importEdgeSchema>;
export type Module = z.infer<typeof moduleSchema>;
export type ModuleEdge = z.infer<typeof moduleEdgeSchema>;
