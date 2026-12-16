import { z } from "zod";

export const videoIconSchema = z.enum([
  "door",
  "gear",
  "route",
  "inbox",
  "outbox",
  "eye",
  "wrench",
  "box",
  "database",
  "shield",
  "terminal",
  "search",
  "plug",
  "doc",
  "globe",
  "layers",
]);

export const videoActorIconSchema = z.enum(["person", "phone", "terminal", "laptop"]);

export const captionsSchema = z.object({
  beginner: z.string().min(1).max(600),
  developer: z.string().min(1).max(600),
  expert: z.string().min(1).max(600),
});

export const videoStorySchema = z.object({
  actor: z.string().min(1).max(120),
  actorIcon: videoActorIconSchema,
  input: z.string().min(1).max(120),
  output: z.string().min(1).max(120),
  caption: captionsSchema,
});

export const videoScriptPartSchema = z.object({
  moduleId: z.string().min(1).max(120),
  label: z.string().min(1).max(120),
  icon: videoIconSchema,
  caption: captionsSchema,
});

export const videoScriptFlowSchema = z.object({
  subject: z.string().min(1).max(120),
  stops: z
    .array(
      z.object({
        moduleId: z.string().min(1).max(120),
        caption: captionsSchema,
      }),
    )
    .min(2)
    .max(5),
});

export const videoScriptStepSchema = z.object({
  file: z.string().min(1).max(300),
  lines: z.tuple([z.number().int().positive(), z.number().int().positive()]),
  title: z.string().min(1).max(120),
  focusLine: z.number().int().positive(),
  callout: z.string().min(1).max(120),
  caption: captionsSchema,
});

export const videoScriptStartSchema = z.object({
  file: z.string().min(1).max(300),
  why: z.string().min(1).max(300),
});

export const videoScriptReplySchema = z.object({
  tagline: captionsSchema,
  story: videoStorySchema,
  parts: z.array(videoScriptPartSchema).min(1).max(7),
  flow: videoScriptFlowSchema.nullable(),
  steps: z.array(videoScriptStepSchema).max(4),
  startHere: z.array(videoScriptStartSchema).min(1).max(3),
});

export const videoScriptSchema = videoScriptReplySchema.extend({
  parts: z.array(videoScriptPartSchema).min(1).max(5),
  version: z.union([z.literal(4), z.literal(5)]),
  source: z.enum(["nexus", "fallback"]),
  model: z.string().optional(),
  provider: z.string().optional(),
});

export type VideoIcon = z.infer<typeof videoIconSchema>;
export type ActorIcon = z.infer<typeof videoActorIconSchema>;
export type Captions = z.infer<typeof captionsSchema>;
export type VideoStory = z.infer<typeof videoStorySchema>;
export type VideoScriptPart = z.infer<typeof videoScriptPartSchema>;
export type VideoScriptFlow = z.infer<typeof videoScriptFlowSchema>;
export type VideoScriptStep = z.infer<typeof videoScriptStepSchema>;
export type VideoScriptStart = z.infer<typeof videoScriptStartSchema>;
export type VideoScriptReply = z.infer<typeof videoScriptReplySchema>;
export type VideoScript = z.infer<typeof videoScriptSchema>;
