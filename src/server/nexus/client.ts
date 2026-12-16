import OpenAI, { APIError } from "openai";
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
const TRANSPORT_RETRY_MS = 1500;

class ValidationFailure extends Error {}

export class NexusApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly resetsInSeconds: number | null;
  readonly provider: string | null;

  constructor(status: number, code: string, message: string, resetsInSeconds: number | null, provider: string | null = null) {
    super(message);
    this.name = "NexusApiError";
    this.status = status;
    this.code = code;
    this.resetsInSeconds = resetsInSeconds;
    this.provider = provider;
  }
}

export function friendlyApiMessage(error: NexusApiError): string {
  const name = error.provider ?? "Nexus";
  if (error.code === "usage_limit_reached" || error.status === 429) {
    if (error.resetsInSeconds && error.resetsInSeconds > 0) {
      return `${name} usage limit reached. Try again in ${Math.max(1, Math.floor(error.resetsInSeconds / 60))} min.`;
    }
    return `${name} usage limit reached. Try again later.`;
  }
  if (error.status === 401) return `${name} rejected the API key (401).`;
  if (error.status === 403) return `${name} denied the request (403).`;
  if (error.status === 0) return `Could not reach ${name}. Check the connection and try again.`;
  return `${name} error ${error.status}: ${error.message}`;
}

type NexusClient = { client: OpenAI; model: string };
type Route = NexusClient & { provider?: string };

const DEFAULT_FALLBACK_MODEL = "deepseek-v4.1-flash";
const DEFAULT_FALLBACK_PROVIDER = "OpenDesign";
const CAP_SKIP_DEFAULT_MS = 30 * 60 * 1000;

let cached: { key: string; value: NexusClient } | null = null;
let fallbackCached: { key: string; value: Route } | null = null;
let nexusCappedUntil = 0;

function isCapError(error: NexusApiError): boolean {
  return error.status === 429 || error.code === "usage_limit_reached";
}

function fallbackRoute(): Route | null {
  const apiKey = process.env.FALLBACK_API_KEY;
  const baseURL = process.env.FALLBACK_BASE_URL;
  if (!apiKey || !baseURL) return null;
  const model = process.env.FALLBACK_MODEL?.trim() || DEFAULT_FALLBACK_MODEL;
  const provider = process.env.FALLBACK_PROVIDER?.trim() || DEFAULT_FALLBACK_PROVIDER;
  const key = `${baseURL}\u0000${apiKey.length}\u0000${model}\u0000${provider}`;
  if (fallbackCached?.key === key) return fallbackCached.value;
  const value = { client: new OpenAI({ apiKey, baseURL, maxRetries: 0 }), model, provider };
  fallbackCached = { key, value };
  return value;
}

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

function extractJson(body: string): string | null {
  const start = body.search(/[[{]/);
  if (start === -1) return null;
  const open = body[start];
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < body.length; index += 1) {
    const char = body[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === open) depth += 1;
    else if (char === close) {
      depth -= 1;
      if (depth === 0) return body.slice(start, index + 1);
    }
  }
  return null;
}

function parseJson(content: string): unknown {
  const body = stripFences(content);
  if (!body) throw new ValidationFailure("The reply was empty.");
  try {
    return JSON.parse(body);
  } catch {
    const extracted = extractJson(body);
    if (extracted) {
      try {
        return JSON.parse(extracted);
      } catch {
        throw new ValidationFailure(`The reply was not valid JSON. (${body.length} chars, ends "${body.slice(-40)}")`);
      }
    }
    throw new ValidationFailure(`The reply was not valid JSON. (${body.length} chars, starts "${body.slice(0, 40)}")`);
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

type NexusErrorBody = { code?: unknown; message?: unknown; resets_in_seconds?: unknown };

function toNexusApiError(error: APIError, provider: string | null = null): NexusApiError {
  const status = error.status ?? 0;
  const body = (error.error ?? {}) as NexusErrorBody;
  const code = typeof error.code === "string" ? error.code : typeof body.code === "string" ? body.code : "";
  const message = typeof body.message === "string" ? body.message : error.message;
  const resets = typeof body.resets_in_seconds === "number" ? body.resets_in_seconds : null;
  return new NexusApiError(status, code, message, resetsInSeconds(resets), provider);
}

function resetsInSeconds(value: number | null): number | null {
  return value !== null && Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
}

function messageText(content: string | null | undefined): string {
  return (content ?? "").slice(0, MAX_ECHO_CHARS);
}

function replyContent(content: string | null | undefined): string {
  return content ?? "";
}

function emit(input: { onEvent?: (event: NexusEvent) => void }, event: NexusEvent): void {
  input.onEvent?.(event);
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransportError(error: NexusApiError): boolean {
  return error.status === 0 || error.status >= 500;
}

export async function callJson<T extends z.ZodType>(input: CallJsonInput<T>): Promise<z.infer<T>> {
  const fallback = fallbackRoute();
  let route: Route = fallback && Date.now() < nexusCappedUntil ? fallback : nexusClient();
  const id = randomUUID();
  const startedAt = Date.now();
  const base = { id, stage: input.stage, label: input.label, startedAt, recorded: false } as const;
  emit(input, { ...base, status: "running" });

  const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
    { role: "system", content: input.system },
    { role: "user", content: input.user },
  ];

  let transportRetried = false;
  let failure: Error | null = null;

  const send = async (): Promise<{ content: string; response: OpenAI.Chat.Completions.ChatCompletion }> => {
    for (;;) {
      try {
        const response = await route.client.chat.completions.create({
          model: route.model,
          messages,
          max_tokens: input.maxTokens ?? DEFAULT_MAX_TOKENS,
          reasoning_effort: input.reasoningEffort,
          response_format: {
            type: "json_schema",
            json_schema: { name: input.schemaName, schema: toJsonSchema(input.schema) },
          },
        });
        const choice = response.choices[0];
        return { content: replyContent(choice?.message.content), response };
      } catch (error) {
        const apiError = error instanceof APIError ? toNexusApiError(error, route.provider ?? null) : null;
        if (apiError && fallback && route !== fallback && isCapError(apiError)) {
          nexusCappedUntil = Date.now() + (apiError.resetsInSeconds ? apiError.resetsInSeconds * 1000 : CAP_SKIP_DEFAULT_MS);
          route = fallback;
          continue;
        }
        if (apiError && !transportRetried && isTransportError(apiError)) {
          transportRetried = true;
          emit(input, { ...base, status: "retry" });
          await wait(TRANSPORT_RETRY_MS);
          continue;
        }
        throw error;
      }
    }
  };

  const giveUp = (error: Error): never => {
    emit(input, { ...base, status: "error", ms: Date.now() - startedAt });
    throw error;
  };

  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt > 0) emit(input, { ...base, status: "retry" });
    let content = "";
    try {
      const { content: text, response } = await send();
      content = text;
      if (response.choices[0]?.finish_reason === "length") {
        throw new ValidationFailure("The reply hit the token limit before it finished.");
      }
      const parsed = input.schema.safeParse(parseJson(content));
      if (!parsed.success) throw new ValidationFailure(describeZodError(parsed.error));

      emit(input, {
        ...base,
        status: "done",
        model: response.model || route.model,
        ...(route.provider ? { provider: route.provider } : {}),
        promptTokens: response.usage?.prompt_tokens ?? 0,
        completionTokens: response.usage?.completion_tokens ?? 0,
        ms: Date.now() - startedAt,
      });
      return parsed.data as z.infer<T>;
    } catch (error) {
      failure = toError(error);
      if (error instanceof ValidationFailure) {
        messages.push({ role: "assistant", content: messageText(content) });
        messages.push({ role: "user", content: `${RETRY_NOTE}\n\nProblem: ${error.message}` });
        continue;
      }
      const finalError = error instanceof APIError ? toNexusApiError(error, route.provider ?? null) : failure;
      giveUp(finalError);
    }
  }

  emit(input, { ...base, status: "error", ms: Date.now() - startedAt });
  throw failure ?? new Error("Nexus call failed");
}
