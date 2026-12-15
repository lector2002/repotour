import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NexusEvent, SourceFile } from "@/contracts";

const store = new Map<string, unknown>();
const callJson = vi.fn();

vi.mock("./summaryCache", async () => {
  const actual = await vi.importActual<typeof import("./summaryCache")>("./summaryCache");
  return {
    summaryHash: actual.summaryHash,
    summaryEntrySchema: actual.summaryEntrySchema,
    readSummary: async (hash: string) => {
      const parsed = actual.summaryEntrySchema.safeParse(store.get(hash));
      return parsed.success ? parsed.data : null;
    },
    writeSummary: async (hash: string, entry: unknown) => {
      store.set(hash, entry);
    },
  };
});

vi.mock("@/server/nexus/client", async () => {
  const actual = await vi.importActual<typeof import("@/server/nexus/client")>("@/server/nexus/client");
  return { callJson, NexusApiError: actual.NexusApiError };
});

const { summarizeFiles } = await import("./fileSummaries");
const { summaryHash } = await import("./summaryCache");

const file: SourceFile = {
  path: "src/alpha.ts",
  lang: "ts",
  content: "export function alpha() {\n  return 1;\n}\n",
  lines: 3,
  size: 40,
  score: 1,
};

function doneEvent(overrides: Partial<NexusEvent>): NexusEvent {
  return {
    id: "call-1",
    stage: "file",
    label: file.path,
    status: "done",
    startedAt: Date.now(),
    recorded: false,
    ...overrides,
  };
}

beforeEach(() => {
  store.clear();
  callJson.mockReset();
});

describe("summarizeFiles with a summary cache", () => {
  it("emits a cached file event with the stored model, tokens and ms", async () => {
    store.set(summaryHash(file.path, file.content), {
      summary: { path: file.path, role: "util", summary: "Alpha helper.", symbols: [] },
      call: { model: "stored/model", promptTokens: 111, completionTokens: 22, ms: 33 },
    });
    const events: NexusEvent[] = [];

    const result = await summarizeFiles({ files: [file], onEvent: (event) => events.push(event) });

    expect(callJson).not.toHaveBeenCalled();
    expect(result.summaries).toEqual([{ path: file.path, role: "util", summary: "Alpha helper.", symbols: [] }]);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      stage: "file",
      label: file.path,
      status: "done",
      model: "stored/model",
      promptTokens: 111,
      completionTokens: 22,
      ms: 33,
      cached: true,
      recorded: false,
    });
  });

  it("re-summarizes an old entry that has no call and stores the new shape", async () => {
    const hash = summaryHash(file.path, file.content);
    store.set(hash, { path: file.path, role: "other", summary: "Old entry.", symbols: [] });
    callJson.mockImplementation(async (input: { onEvent?: (event: NexusEvent) => void }) => {
      input.onEvent?.(doneEvent({ status: "running" }));
      input.onEvent?.(doneEvent({ model: "fresh/model", promptTokens: 5, completionTokens: 6, ms: 7 }));
      return { role: "util", summary: "Fresh summary.", symbols: ["alpha"] };
    });
    const events: NexusEvent[] = [];

    const result = await summarizeFiles({ files: [file], onEvent: (event) => events.push(event) });

    expect(callJson).toHaveBeenCalledTimes(1);
    expect(result.summaries[0]?.summary).toBe("Fresh summary.");
    expect(store.get(hash)).toEqual({
      summary: { path: file.path, role: "util", summary: "Fresh summary.", symbols: [{ name: "alpha", kind: "function", line: 1 }] },
      call: { model: "fresh/model", promptTokens: 5, completionTokens: 6, ms: 7 },
    });
  });
});
