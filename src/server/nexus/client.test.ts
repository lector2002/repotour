import { beforeEach, describe, expect, it, vi } from "vitest";
import { APIError } from "openai";
import { z } from "zod";
import type { NexusEvent } from "@/contracts";
import { providerLabel } from "@/features/nexus/provider";

const create = vi.fn();

vi.mock("openai", async () => {
  const actual = await vi.importActual<typeof import("openai")>("openai");
  return {
    default: class {
      chat: { completions: { create: (body: unknown) => unknown } };
      constructor(options: { baseURL: string }) {
        this.chat = { completions: { create: (body: unknown) => create(body, options.baseURL) } };
      }
    },
    APIError: actual.APIError,
  };
});

const clientModule = await import("./client");
const { callJson, stripFences, NexusApiError, friendlyApiMessage } = clientModule;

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
  vi.stubEnv("FALLBACK_BASE_URL", "");
  vi.stubEnv("FALLBACK_API_KEY", "");
  vi.stubEnv("FALLBACK_MODEL", "");
  vi.stubEnv("FALLBACK_PROVIDER", "");
});

describe("stripFences", () => {
  it("removes a json code fence", () => {
    expect(stripFences('```json\n{"a":1}\n```')).toBe('{"a":1}');
    expect(stripFences('{"a":1}')).toBe('{"a":1}');
  });

  it("extracts JSON wrapped in prose", async () => {
    const wrapped = 'Sure! Here is the JSON you asked for:\n{"role":"core","summary":"ok"}\nLet me know if you need more.';
    create.mockResolvedValueOnce(reply(wrapped));
    await expect(callJson(base)).resolves.toEqual({ role: "core", summary: "ok" });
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

  it("retries once after 1.5 s on a 5xx and then succeeds", async () => {
    vi.useFakeTimers();
    const failing = new APIError(503, undefined, "Service unavailable", undefined);
    create.mockRejectedValueOnce(failing).mockResolvedValueOnce(reply('{"role":"core","summary":"ok"}'));
    const { events, onEvent } = collect();

    const pending = callJson({ ...base, onEvent });
    await vi.advanceTimersByTimeAsync(1500);
    const value = await pending;

    expect(value.summary).toBe("ok");
    expect(events.map((event) => event.status)).toEqual(["running", "retry", "done"]);
    expect(create).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("does not retry a 4xx and throws a typed NexusApiError", async () => {
    const body = { code: "usage_limit_reached", message: "capped", resets_in_seconds: 3690 };
    create.mockRejectedValueOnce(new APIError(429, body, "429 capped", undefined));
    const { events, onEvent } = collect();

    let error: InstanceType<typeof NexusApiError> | null = null;
    try {
      await callJson({ ...base, onEvent });
    } catch (cause) {
      error = cause as InstanceType<typeof NexusApiError>;
    }
    expect(error).toBeInstanceOf(NexusApiError);
    expect(error?.status).toBe(429);
    expect(error?.code).toBe("usage_limit_reached");
    expect(error?.resetsInSeconds).toBe(3690);
    if (error) expect(friendlyApiMessage(error)).toBe("Nexus usage limit reached. Try again in 61 min.");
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

describe("fallback provider", () => {
  const FALLBACK_URL = "http://fallback.test/v1";
  const capped = () =>
    new APIError(429, { code: "usage_limit_reached", message: "capped", resets_in_seconds: 86400 }, "429 capped", undefined);

  async function freshClient() {
    vi.stubEnv("FALLBACK_BASE_URL", FALLBACK_URL);
    vi.stubEnv("FALLBACK_API_KEY", "y".repeat(12));
    vi.stubEnv("FALLBACK_MODEL", "deepseek-v4.1-flash");
    vi.stubEnv("FALLBACK_PROVIDER", "OpenDesign");
    vi.resetModules();
    return import("./client");
  }

  it("sends the call to the fallback when Nexus answers usage_limit_reached and labels it honestly", async () => {
    const fresh = await freshClient();
    create.mockRejectedValueOnce(capped());
    create.mockResolvedValueOnce(reply('{"role":"core","summary":"ok"}', "stop", "deepseek-v4.1-flash"));
    const { events, onEvent } = collect();

    const value = await fresh.callJson({ ...base, onEvent });

    expect(value.summary).toBe("ok");
    expect(create.mock.calls.map((call) => call[1])).toEqual(["http://nexus.test/v1", FALLBACK_URL]);
    expect(create.mock.calls[1]?.[0].model).toBe("deepseek-v4.1-flash");
    const done = events.find((event) => event.status === "done");
    expect(done?.model).toBe("deepseek-v4.1-flash");
    expect(done?.provider).toBe("OpenDesign");
    expect(providerLabel(done ?? {})).toBe("DeepSeek via OpenDesign (Nexus at its cap)");
  });

  it("skips Nexus for the next calls of the run after the first cap answer", async () => {
    const fresh = await freshClient();
    create.mockRejectedValueOnce(capped());
    create.mockResolvedValue(reply('{"role":"core","summary":"ok"}', "stop", "deepseek-v4.1-flash"));

    await fresh.callJson(base);
    await fresh.callJson(base);

    expect(create.mock.calls.map((call) => call[1])).toEqual(["http://nexus.test/v1", FALLBACK_URL, FALLBACK_URL]);
  });

  it("tries Nexus again once the cap's reset time has passed", async () => {
    vi.useFakeTimers();
    const fresh = await freshClient();
    create.mockRejectedValueOnce(capped());
    create.mockResolvedValue(reply('{"role":"core","summary":"ok"}'));

    await fresh.callJson(base);
    vi.advanceTimersByTime(86_401_000);
    await fresh.callJson(base);

    expect(create.mock.calls.map((call) => call[1])).toEqual(["http://nexus.test/v1", FALLBACK_URL, "http://nexus.test/v1"]);
    vi.useRealTimers();
  });

  it("never names Nexus when the fallback itself fails", async () => {
    const fresh = await freshClient();
    create.mockRejectedValueOnce(capped());
    create.mockRejectedValueOnce(new APIError(401, { message: "bad key" }, "401", undefined));

    const error = await fresh.callJson(base).catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(fresh.NexusApiError);
    expect(fresh.friendlyApiMessage(error as InstanceType<typeof NexusApiError>)).toBe(
      "OpenDesign rejected the API key (401).",
    );
  });
});
