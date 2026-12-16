import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { VideoScript } from "@/contracts";

const state = vi.hoisted(() => ({
  generate: vi.fn(),
  load: vi.fn(),
}));

vi.mock("@/server/ingest", async () => {
  const { tmpdir: osTmp } = await import("node:os");
  const { join: pathJoin } = await import("node:path");
  return { cacheDir: (...parts: string[]) => pathJoin(osTmp(), "repotour-voice-test", ...parts) };
});

vi.mock("kokoro-js", () => ({
  KokoroTTS: {
    from_pretrained: (...args: unknown[]) => state.load(...args),
  },
}));

const { encodeWav, generateVoice, narrationLines } = await import("./voice");

function script(overrides: Partial<VideoScript> = {}): VideoScript {
  const caption = (text: string) => ({ beginner: text, developer: text, expert: text });
  return {
    version: 5,
    source: "nexus",
    tagline: caption("A toolkit developers use to build a website's server."),
    story: {
      actor: "A visitor",
      actorIcon: "person",
      input: "asks for a web page",
      output: "gets the page back",
      caption: caption("Developers use Express to answer visitors."),
    },
    parts: [
      { moduleId: "core", label: "Core", icon: "gear", caption: caption("Core caption.") },
      { moduleId: "router", label: "Router", icon: "route", caption: caption("Router caption.") },
    ],
    flow: {
      subject: "the visitor's request",
      stops: [
        { moduleId: "router", caption: caption("The request arrives.") },
        { moduleId: "core", caption: caption("The handler replies.") },
      ],
    },
    steps: [
      { file: "src/router.ts", lines: [1, 4], title: "Router", focusLine: 2, callout: "picks the code to run", caption: caption("Step one caption.") },
      { file: "src/core.ts", lines: [1, 4], title: "Core", focusLine: 2, callout: "sends the page back", caption: caption("Step two caption.") },
    ],
    startHere: [{ file: "src/router.ts", why: "The front door." }],
    ...overrides,
  };
}

afterAll(async () => {
  await rm(join(tmpdir(), "repotour-voice-test"), { recursive: true, force: true });
});

describe("narrationLines", () => {
  it("returns one line per scene: title, overview, each tile in flow order, recap, end card", () => {
    const value = script();
    const lines = narrationLines(value, "beginner", { owner: "expressjs", repo: "express" });
    const tileKeys = value.parts.map((_, index) => `part-${index}`);
    expect(lines.map((line) => line.key)).toEqual(["title", "story", ...tileKeys, "recap", "summary"]);
    expect(lines[0]?.text).toBe("A toolkit developers use to build a website's server.");
    expect(lines[1]?.text).toBe(`The envelope is ${value.flow!.subject}: watch it go from start to finish.`);
    expect(lines[2]?.text).toBe("The request arrives.");
    expect(lines[3]?.text).toBe("The handler replies.");
    expect(lines.at(-2)?.text).toBe(`That is express in ${tileKeys.length} parts, each with one job.`);
    expect(lines.at(-1)?.text).toBe("Start reading here: router.ts first.");
  });

  it("picks the caption for the chosen depth", () => {
    const value = script();
    value.tagline = { beginner: "Plain.", developer: "Dev.", expert: "Expert." };
    expect(narrationLines(value, "expert", { owner: "o", repo: "r" })[0]?.text).toBe("Expert.");
  });
});

describe("encodeWav", () => {
  it("writes a 44-byte RIFF header and 16-bit mono PCM data", () => {
    const samples = new Float32Array([0, 0.5, -0.5, 1]);
    const wav = encodeWav(samples, 24000);
    expect(wav.length).toBe(44 + samples.length * 2);
    expect(wav.toString("ascii", 0, 4)).toBe("RIFF");
    expect(wav.readUInt32LE(4)).toBe(36 + samples.length * 2);
    expect(wav.toString("ascii", 8, 12)).toBe("WAVE");
    expect(wav.toString("ascii", 12, 16)).toBe("fmt ");
    expect(wav.readUInt32LE(16)).toBe(16);
    expect(wav.readUInt16LE(20)).toBe(1);
    expect(wav.readUInt16LE(22)).toBe(1);
    expect(wav.readUInt32LE(24)).toBe(24000);
    expect(wav.readUInt32LE(28)).toBe(48000);
    expect(wav.readUInt16LE(32)).toBe(2);
    expect(wav.readUInt16LE(34)).toBe(16);
    expect(wav.toString("ascii", 36, 40)).toBe("data");
    expect(wav.readUInt32LE(40)).toBe(samples.length * 2);
    expect(wav.readInt16LE(44)).toBe(0);
    expect(wav.readInt16LE(46)).toBe(Math.round(0.5 * 0x7fff));
    expect(wav.readInt16LE(48)).toBe(Math.round(-0.5 * 0x8000));
    expect(wav.readInt16LE(50)).toBe(0x7fff);
  });
});

describe("generateVoice", () => {
  beforeEach(() => {
    state.generate.mockReset();
    state.load.mockReset();
    state.load.mockImplementation(async () => ({ generate: state.generate }));
    state.generate.mockImplementation(async (text: string) => ({
      audio: new Float32Array(Math.max(1, text.length)),
      sampling_rate: 24000,
    }));
  });

  it("caches each wav with a manifest and reuses it when the text is the same", async () => {
    const value = script({ startHere: [{ file: "src/router.ts", why: "The front door." }] });
    const expected = narrationLines(value, "beginner", { owner: "acme", repo: "widgets" }).length;
    const first = await generateVoice("acme", "widgets", "sha-a", value, "beginner");
    expect(first).toHaveLength(expected);
    expect(state.generate).toHaveBeenCalledTimes(expected);
    expect(first[0]?.wav.toString("ascii", 0, 4)).toBe("RIFF");

    const second = await generateVoice("acme", "widgets", "sha-a", value, "beginner");
    expect(second.map((line) => line.key)).toEqual(first.map((line) => line.key));
    expect(second[0]?.durationMs).toBe(first[0]?.durationMs);
    expect(state.generate).toHaveBeenCalledTimes(expected);

    const changed = script({ tagline: { beginner: "A new tagline.", developer: "A new tagline.", expert: "A new tagline." } });
    await generateVoice("acme", "widgets", "sha-a", changed, "beginner");
    expect(state.generate).toHaveBeenCalledTimes(expected + 1);
  });

  it("retries the model load on the next call after a failure", async () => {
    vi.resetModules();
    const failing = vi.fn().mockRejectedValueOnce(new Error("no model")).mockResolvedValue({ generate: state.generate });
    vi.doMock("kokoro-js", () => ({ KokoroTTS: { from_pretrained: (...args: unknown[]) => failing(...args) } }));
    const fresh = await import("./voice");
    const value = script();
    await expect(fresh.generateVoice("acme", "widgets", "sha-retry", value, "beginner")).rejects.toThrow("no model");
    const lines = await fresh.generateVoice("acme", "widgets", "sha-retry", value, "beginner");
    expect(lines).toHaveLength(fresh.narrationLines(value, "beginner", { owner: "acme", repo: "widgets" }).length);
    expect(failing).toHaveBeenCalledTimes(2);
  });
});
