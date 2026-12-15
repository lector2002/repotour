import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { NexusEvent } from "@/contracts";

const create = vi.fn();

vi.mock("openai", () => ({
  default: class {
    chat = { completions: { create } };
  },
}));

const { callJson, stripFences } = await import("./client");

const schema = z.object({ role: z.string(), summary: z.string() });

function reply(content: string, finishReason = "stop", model = "routed/model") {
  return {
    model,
    choices: [{ message: { content }, finish_reason: finishReason }],
    usage: { prompt_tokens: 120, completion_tokens: 30 },
  };
}

function collect(): { events: NexusEvent[]; onEvent: (event: NexusEvent) => void } {
  const events: NexusEvent[] = [];
  return { events, onEvent: (event) => events.push(event) };
}

const base = {
  stage: "file" as const,
  label: "src/a.ts",
  system: "sys",
  user: "usr",
  schema,
  schemaName: "file_summary",
  reasoningEffort: "low" as const,
};

beforeEach(() => {
  create.mockReset();
  vi.stubEnv("FIREWORKS_API_KEY", "x".repeat(12));
  vi.stubEnv("NEXUS_BASE_URL", "http://nexus.test/v1");
  vi.stubEnv("NEXUS_MODEL", "auto");
});

describe("stripFences", () => {
  it("removes a json code fence", () => {
    expect(stripFences('```json\n{"a":1}\n```')).toBe('{"a":1}');
    expect(stripFences('{"a":1}')).toBe('{"a":1}');
  });
});

describe("callJson", () => {
  it("emits running then done with the routed model and usage", async () => {
    create.mockResolvedValueOnce(reply('{"role":"core","summary":"Does a thing."}'));
    const { events, onEvent } = collect();

    const value = await callJson({ ...base, onEvent });

    expect(value).toEqual({ role: "core", summary: "Does a thing." });
    expect(events.map((event) => event.status)).toEqual(["running", "done"]);
    expect(events[1]).toMatchObject({
      stage: "file",
      label: "src/a.ts",
      model: "routed/model",
      promptTokens: 120,
      completionTokens: 30,
    });
    expect(events[1]?.ms).toBeGreaterThanOrEqual(0);
    expect(events[0]?.id).toBe(events[1]?.id);
  });

  it("asks for a json schema response with the given effort and a generous token cap", async () => {
    create.mockResolvedValueOnce(reply('{"role":"core","summary":"ok"}'));
    await callJson({ ...base, maxTokens: 5000 });
    const params = create.mock.calls[0]?.[0];
    expect(params.model).toBe("auto");
    expect(params.reasoning_effort).toBe("low");
    expect(params.max_tokens).toBe(5000);
    expect(params.response_format.type).toBe("json_schema");
    expect(params.response_format.json_schema.name).toBe("file_summary");
    expect(params.response_format.json_schema.schema.type).toBe("object");
  });

  it("defaults max_tokens to 12000", async () => {
    create.mockResolvedValueOnce(reply('{"role":"core","summary":"ok"}'));
    await callJson(base);
    expect(create.mock.calls[0]?.[0].max_tokens).toBe(12000);
  });

  it("retries once with the validation error, then succeeds", async () => {
    create.mockResolvedValueOnce(reply('{"role":"core"}')).mockResolvedValueOnce(reply('{"role":"core","summary":"fixed"}'));
    const { events, onEvent } = collect();

    const value = await callJson({ ...base, onEvent });

    expect(value.summary).toBe("fixed");
    expect(events.map((event) => event.status)).toEqual(["running", "retry", "done"]);
    const second = create.mock.calls[1]?.[0];
    const messages = second.messages as Array<{ role: string; content: string }>;
    expect(messages).toHaveLength(4);
    expect(messages[2]?.role).toBe("assistant");
    expect(messages[3]?.content).toContain("summary");
  });

  it("retries when the reply is not JSON at all", async () => {
    create.mockResolvedValueOnce(reply("I cannot help with that")).mockResolvedValueOnce(reply('{"role":"core","summary":"ok"}'));
    await expect(callJson(base)).resolves.toMatchObject({ summary: "ok" });
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("treats a length stop as a failure", async () => {
    create.mockResolvedValueOnce(reply('{"role":"core","summary":"cut', "length"));
    create.mockResolvedValueOnce(reply('{"role":"core","summary":"ok"}'));
    const { events, onEvent } = collect();
    await callJson({ ...base, onEvent });
    expect(events.map((event) => event.status)).toEqual(["running", "retry", "done"]);
  });

  it("gives up after two failures and emits error", async () => {
    create.mockResolvedValueOnce(reply("nope")).mockResolvedValueOnce(reply("still nope"));
    const { events, onEvent } = collect();

    await expect(callJson({ ...base, onEvent })).rejects.toThrow(/JSON/);
    expect(events.map((event) => event.status)).toEqual(["running", "retry", "error"]);
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("does not retry a transport error", async () => {
    create.mockRejectedValueOnce(new Error("socket hang up"));
    const { events, onEvent } = collect();

    await expect(callJson({ ...base, onEvent })).rejects.toThrow("socket hang up");
    expect(events.map((event) => event.status)).toEqual(["running", "error"]);
    expect(create).toHaveBeenCalledTimes(1);
  });
});

describe("configuration", () => {
  it("refuses to run without credentials and never echoes values", async () => {
    vi.stubEnv("FIREWORKS_API_KEY", "");
    vi.resetModules();
    const fresh = await import("./client");
    await expect(fresh.callJson(base)).rejects.toThrow("Nexus is not configured");
  });
});
