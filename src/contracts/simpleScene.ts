import { z } from "zod";

export const SIMPLE_KINDS = ["person", "entry", "router", "checker", "worker", "helper", "storage", "package", "answer"] as const;

export type SimpleKind = (typeof SIMPLE_KINDS)[number];

const VAGUE_NAME = /\b(core|shared|helper|helpers|util|utils|utilities|misc|common|details|manager|handler)\b/i;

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

function stationName() {
  return plainWords(1, 3, "Station name").refine((text) => !VAGUE_NAME.test(text), "Use a clearer name that says what the part does for the request, like \"Front door\", \"Login check\" or \"Page builder\".");
}

export const simpleStationSchema = z.object({
  id: z
    .string()
    .min(1)
    .max(30)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Station id must be kebab-case"),
  name: stationName(),
  sentence: plainSentence(14),
  kind: z.string(),
  module: z.string(),
});

export const simpleStatePairSchema = z.object({
  name: plainWords(1, 3, "State name"),
  value: plainWords(1, 8, "State value"),
});

export const simpleStepSchema = z.object({
  station: z.string(),
  say: plainSentence(14),
  carrying: plainWords(1, 8, "Carrying"),
  file: z.string(),
});

export const simpleStepReplySchema = simpleStepSchema.extend({
  state: z.array(simpleStatePairSchema).max(6),
  line: z.number().int().positive().optional(),
});

export const simpleStepStrictSchema = simpleStepSchema.extend({
  state: z.array(simpleStatePairSchema).min(1).max(4),
  lines: z.tuple([z.number().int().positive(), z.number().int().positive()]).optional(),
  line: z.number().int().positive().optional(),
});

export const simpleSceneReplySchema = z.object({
  title: plainWords(1, 8, "Title"),
  ball: plainWords(1, 4, "Ball"),
  stations: z.array(simpleStationSchema).min(1).max(8),
  steps: z.array(simpleStepReplySchema).min(3).max(9),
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
    const firstStation = scene.stations[0];
    if (firstStation && firstStation.kind !== "person") {
      ctx.addIssue({ code: "custom", path: ["stations", 0, "kind"], message: "The first station must have kind person." });
    }
    if (firstStation && scene.steps[0] && scene.steps[0].station !== firstStation.id) {
      ctx.addIssue({ code: "custom", path: ["steps", 0, "station"], message: "The first step must be at the first station, the person." });
    }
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
  version: z.literal(3),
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

export type SimpleStation = z.infer<typeof simpleStationSchema>;
export type SimpleStatePair = z.infer<typeof simpleStatePairSchema>;
export type SimpleStep = z.infer<typeof simpleStepSchema>;
export type SimpleSceneReply = z.infer<typeof simpleSceneReplySchema>;
export type SimpleScene = z.infer<typeof simpleSceneSchema>;
export type SimpleSceneRecord = z.infer<typeof simpleSceneRecordSchema>;
