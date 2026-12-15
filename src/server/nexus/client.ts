import OpenAI from "openai";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { toJsonSchema, type NexusEvent, type NexusStage } from "@/contracts";

export type ReasoningEffort = "low" | "medium" | "high";

export type CallJsonInput<T extends z.ZodType> = {
  stage: NexusStage;
  label: string;
  system: string;
  user: string;
  schema: T;
  schemaName: string;
  reasoningEffort: ReasoningEffort;
  maxTokens?: number;
  onEvent?: (event: NexusEvent) => void;
};

const DEFAULT_MAX_TOKENS = 12000;
const RETRY_NOTE =
  "Your previous reply could not be used. Return only JSON that matches the schema, with no prose and no code fences.";
const MAX_ECHO_CHARS = 4000;

class ValidationFailure extends Error {}

type NexusClient = { client: OpenAI; model: string };

let cached: { key: string; value: NexusClient } | null = null;

function nexusClient(): NexusClient {
  const apiKey = process.env.FIREWORKS_API_KEY;
  const baseURL = process.env.NEXUS_BASE_URL;
  if (!apiKey || !baseURL) throw new Error("Nexus is not configured");
  const key = `${baseURL}\u0000${apiKey.length}`;
  if (cached?.key === key) return cached.value;
  const model = process.env.NEXUS_MODEL?.trim() || "auto";
  const value = { client: new OpenAI({ apiKey, baseURL, maxRetries: 0 }), model };
  cached = { key, value };
  return value;
}

export function stripFences(content: string): string {
  const trimmed = content.trim();
  const fenced = /^```[a-zA-Z0-9_-]*\s*\n?([\s\S]*?)\n?```$/.exec(trimmed);
  return (fenced?.[1] ?? trimmed).trim();
}

function parseJson(content: string): unknown {
  const body = stripFences(content);
  if (!body) throw new ValidationFailure("The reply was empty.");
  try {
    return JSON.parse(body);
  } catch {
    throw new ValidationFailure("The reply was not valid JSON.");
  }
}

function describeZodError(error: z.ZodError): string {
  const issues = error.issues.slice(0, 6).map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`);
  return `JSON did not match the schema. ${issues.join("; ")}`;
}

function toError(error: unknown): Error {
  if (error instanceof Error) return error;
  return new Error(String(error));
}

function messageText(content: string | null | undefined): string {
  return (content ?? "").slice(0, MAX_ECHO_CHARS);
}

function emit(input: { onEvent?: (event: NexusEvent) => void }, event: NexusEvent): void {
  input.onEvent?.(event);
}

export async function callJson<T extends z.ZodType>(input: CallJsonInput<T>): Promise<z.infer<T>> {
  const { client, model } = nexusClient();
  const id = randomUUID();
  const startedAt = Date.now();
  const base = { id, stage: input.stage, label: input.label, startedAt, recorded: false } as const;
  emit(input, { ...base, status: "running" });

  const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
    { role: "system", content: input.system },
    { role: "user", content: input.user },
  ];

  let failure: Error | null = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt > 0) emit(input, { ...base, status: "retry" });
    let content = "";
    try {
      const response = await client.chat.completions.create({
        model,
        messages,
        max_tokens: input.maxTokens ?? DEFAULT_MAX_TOKENS,
        reasoning_effort: input.reasoningEffort,
        response_format: {
          type: "json_schema",
          json_schema: { name: input.schemaName, schema: toJsonSchema(input.schema) },
        },
      });

      const choice = response.choices[0];
      content = messageText(choice?.message.content);
      if (choice?.finish_reason === "length") {
        throw new ValidationFailure("The reply hit the token limit before it finished.");
      }
      const parsed = input.schema.safeParse(parseJson(content));
      if (!parsed.success) throw new ValidationFailure(describeZodError(parsed.error));

      emit(input, {
        ...base,
        status: "done",
        model: response.model || model,
        promptTokens: response.usage?.prompt_tokens ?? 0,
        completionTokens: response.usage?.completion_tokens ?? 0,
        ms: Date.now() - startedAt,
      });
      return parsed.data as z.infer<T>;
    } catch (error) {
      failure = toError(error);
      if (!(error instanceof ValidationFailure)) break;
      messages.push({ role: "assistant", content });
      messages.push({ role: "user", content: `${RETRY_NOTE}\n\nProblem: ${error.message}` });
    }
  }

  emit(input, { ...base, status: "error", ms: Date.now() - startedAt });
  throw failure ?? new Error("Nexus call failed");
}
