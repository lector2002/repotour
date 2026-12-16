import { describe, expect, it, vi } from "vitest";
import type { VideoScript } from "@/contracts";

const state = vi.hoisted(() => ({
  sha: "abc123" as string | null,
  script: null as VideoScript | null,
  generate: vi.fn(),
}));

vi.mock("@/server/analyze/store", () => ({
  latestTourSha: async () => state.sha,
}));

vi.mock("@/server/video/script", () => ({
  readVideoScript: async () => state.script,
}));

vi.mock("@/server/video/voice", () => ({
  VOICE_MODEL: "kokoro-82m",
  generateVoice: (...args: unknown[]) => state.generate(...args),
}));

const { POST } = await import("./route");

const NOTICE = "The voice could not be made, so this video is silent. Turn on subtitles in the player to read the words.";

const script: VideoScript = {
  version: 5,
  source: "nexus",
  tagline: { beginner: "A tiny server.", developer: "A tiny server.", expert: "A tiny server." },
  story: {
    actor: "A visitor",
    actorIcon: "person",
    input: "asks for a page",
    output: "gets the page back",
    caption: { beginner: "A tiny server answers visitors.", developer: "A tiny server answers visitors.", expert: "A tiny server answers visitors." },
  },
  parts: [{ moduleId: "core", label: "Core", icon: "gear", caption: { beginner: "Core.", developer: "Core.", expert: "Core." } }],
  flow: null,
  steps: [],
  startHere: [{ file: "src/router.ts", why: "The front door." }],
};

function request(body: unknown): Request {
  return new Request("http://localhost/api/video-voice", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/video-voice", () => {
  it("returns base64 wav lines when the voice is made", async () => {
    state.sha = "abc123";
    state.script = script;
    state.generate = vi.fn().mockResolvedValue([{ key: "title", durationMs: 1200, wav: Buffer.from("RIFFdata") }]);
    const response = await POST(request({ owner: "acme", repo: "widgets", depth: "beginner" }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.voice).toBe("kokoro-82m");
    expect(body.lines).toHaveLength(1);
    expect(body.lines[0].key).toBe("title");
    expect(body.lines[0].durationMs).toBe(1200);
    expect(Buffer.from(body.lines[0].wav, "base64").toString("ascii")).toBe("RIFFdata");
    expect(body.notice).toBeUndefined();
  });

  it("returns the notice with status 200 when the model throws", async () => {
    state.sha = "abc123";
    state.script = script;
    state.generate = vi.fn().mockRejectedValue(new Error("model load failed"));
    const response = await POST(request({ owner: "acme", repo: "widgets", depth: "beginner" }));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ lines: [], notice: NOTICE });
  });

  it("returns the notice with status 200 when there is no script yet", async () => {
    state.sha = "abc123";
    state.script = null;
    state.generate = vi.fn().mockRejectedValue(new Error("No video script yet for this repository."));
    const response = await POST(request({ owner: "acme", repo: "widgets", depth: "beginner" }));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ lines: [], notice: NOTICE });
  });

  it("returns the notice with status 200 for a body without owner, repo and depth", async () => {
    const response = await POST(request({ owner: "acme" }));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ lines: [], notice: NOTICE });
  });
});
