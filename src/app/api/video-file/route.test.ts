import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { SimpleSceneRecord } from "@/contracts";

const state = vi.hoisted(() => ({ record: null as SimpleSceneRecord | null, dir: "" }));

vi.mock("@/server/simple/scene", () => ({
  readSimpleScene: async () => state.record,
}));

vi.mock("@/server/video/paths", () => ({
  videoOutputPath: (_owner: string, _repo: string, sha: string, generatedAt: number) =>
    join(state.dir, `simple-${sha}-${generatedAt}.mp4`),
}));

const { GET } = await import("./route");

function request(query: string): Request {
  return new Request(`http://localhost/api/video-file?${query}`);
}

beforeAll(async () => {
  state.dir = await mkdtemp(join(tmpdir(), "repotour-video-file-"));
  state.record = {
    version: 3,
    owner: "acme",
    repo: "widgets",
    sha: "abc123",
    scene: {
      title: "How widgets work",
      ball: "your widget",
      stations: [],
      steps: [],
    },
    model: "test-model",
    ms: 1,
    attempts: 1,
    generatedAt: 1797500000000,
  } as SimpleSceneRecord;
  await writeFile(join(state.dir, "simple-abc123-1797500000000.mp4"), Buffer.from("mp4-bytes"));
});

afterAll(async () => {
  await rm(state.dir, { recursive: true, force: true });
});

describe("GET /api/video-file", () => {
  it("rejects a bad owner or repo", async () => {
    for (const query of [
      "owner=../etc&repo=passwd",
      "owner=acme&repo=..",
      "owner=acme&repo=bad%20name",
      "owner=local&repo=other",
    ]) {
      const response = await GET(request(query));
      expect(response.status).toBe(400);
    }
  });

  it("returns 404 when the scene is missing", async () => {
    const saved = state.record;
    state.record = null;
    const response = await GET(request("owner=acme&repo=widgets"));
    state.record = saved;
    expect(response.status).toBe(404);
  });

  it("returns 404 when the file is missing", async () => {
    const saved = state.record;
    state.record = { ...saved!, sha: "other" } as SimpleSceneRecord;
    const response = await GET(request("owner=acme&repo=widgets"));
    state.record = saved;
    expect(response.status).toBe(404);
  });

  it("streams the cached mp4 with content length and no attachment by default", async () => {
    const response = await GET(request("owner=acme&repo=widgets"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("video/mp4");
    expect(response.headers.get("Content-Length")).toBe("9");
    expect(response.headers.get("Content-Disposition")).toBeNull();
    const text = await response.text();
    expect(text).toBe("mp4-bytes");
  });

  it("adds an attachment disposition when download=1", async () => {
    const response = await GET(request("owner=acme&repo=widgets&download=1"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toBe('attachment; filename="repotour-acme-widgets-simple.mp4"');
    await response.body?.cancel();
  });
});
