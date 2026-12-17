import { z } from "zod";

export const simpleShapeSchema = z.enum(["box", "sphere", "cylinder"]);

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function isPlainSentence(text: string): boolean {
  if (/[(){}[\]<>=_`]/.test(text)) return false;
  if (text.includes("::") || text.includes("->")) return false;
  for (const raw of text.trim().split(/\s+/)) {
    const word = raw.replace(/^["'“”‘’.,;:!?]+|["'“”‘’.,;:!?]+$/g, "");
    if (!word) continue;
    if (/^[a-z][A-Za-z0-9]*[A-Z]/.test(word)) return false;
    if (/^[a-z][a-z0-9]*\.[a-z]/.test(word)) return false;
  }
  return true;
}

function plainWords(min: number, max: number, label: string) {
  return z.string().refine((text) => {
    const count = wordCount(text);
    return count >= min && count <= max;
  }, `${label} must be ${min} to ${max} words`);
}

function plainSentence(max: number) {
  return z.string().refine((text) => {
    const count = wordCount(text);
    return count >= 1 && count <= max && isPlainSentence(text);
  }, `Write one plain sentence of at most ${max} words`);
}

export const simpleStationSchema = z.object({
  id: z
    .string()
    .min(1)
    .max(30)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Station id must be kebab-case"),
  name: plainWords(1, 3, "Station name"),
  sentence: plainSentence(14),
  shape: simpleShapeSchema,
  module: z.string(),
});

export const simpleStepSchema = z.object({
  station: z.string(),
  say: plainSentence(14),
  carrying: plainWords(1, 8, "Carrying"),
  file: z.string(),
});

export const simpleStepStrictSchema = simpleStepSchema.extend({
  lines: z.tuple([z.number().int().positive(), z.number().int().positive()]).optional(),
});

export const simpleSceneReplySchema = z.object({
  title: plainWords(1, 8, "Title"),
  ball: plainWords(1, 4, "Ball"),
  stations: z.array(simpleStationSchema).min(1).max(8),
  steps: z.array(simpleStepSchema).min(3).max(9),
});

export const simpleSceneSchema = z
  .object({
    title: plainWords(1, 8, "Title"),
    ball: plainWords(1, 4, "Ball"),
    stations: z.array(simpleStationSchema).min(2).max(6),
    steps: z.array(simpleStepStrictSchema).min(5).max(7),
  })
  .superRefine((scene, ctx) => {
    const ids = new Set<string>();
    scene.stations.forEach((station, index) => {
      if (ids.has(station.id)) {
        ctx.addIssue({ code: "custom", path: ["stations", index, "id"], message: "Station ids must be unique." });
      }
      ids.add(station.id);
    });
    scene.steps.forEach((step, index) => {
      if (!ids.has(step.station)) {
        ctx.addIssue({ code: "custom", path: ["steps", index, "station"], message: "Unknown station id." });
      }
      if (index > 0 && scene.steps[index - 1]!.station === step.station) {
        ctx.addIssue({ code: "custom", path: ["steps", index, "station"], message: "Two steps in a row cannot use the same station." });
      }
    });
  });

export const simpleSceneRecordSchema = z.object({
  version: z.literal(1),
  owner: z.string(),
  repo: z.string(),
  sha: z.string(),
  scene: simpleSceneSchema,
  model: z.string(),
  provider: z.string().optional(),
  ms: z.number(),
  attempts: z.number(),
  generatedAt: z.number(),
});

export type SimpleShape = z.infer<typeof simpleShapeSchema>;
export type SimpleStation = z.infer<typeof simpleStationSchema>;
export type SimpleStep = z.infer<typeof simpleStepSchema>;
export type SimpleSceneReply = z.infer<typeof simpleSceneReplySchema>;
export type SimpleScene = z.infer<typeof simpleSceneSchema>;
export type SimpleSceneRecord = z.infer<typeof simpleSceneRecordSchema>;
