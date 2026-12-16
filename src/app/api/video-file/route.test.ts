import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ sha: "abc123" as string | null, dir: "" }));

vi.mock("@/server/analyze/store", () => ({
  latestTourSha: async () => state.sha,
}));

vi.mock("@/server/video/paths", () => ({
  videoOutputPath: (_owner: string, _repo: string, _sha: string, depth: string, voice: boolean) =>
    join(state.dir, `${depth}-${voice ? "voice" : "novoice"}-v5.mp4`),
  subtitlePath: (videoPath: string) => videoPath.replace(/\.mp4$/, ".vtt"),
}));

const { GET } = await import("./route");

function request(query: string): Request {
  return new Request(`http://localhost/api/video-file?${query}`);
}

beforeAll(async () => {
  state.dir = await mkdtemp(join(tmpdir(), "repotour-video-file-"));
  await writeFile(join(state.dir, "beginner-voice-v5.mp4"), Buffer.from("mp4-bytes"));
  await writeFile(join(state.dir, "beginner-voice-v5.vtt"), "WEBVTT\n\n");
});

afterAll(async () => {
  await rm(state.dir, { recursive: true, force: true });
});

describe("GET /api/video-file", () => {
  it("rejects a bad owner or repo", async () => {
    state.sha = "abc123";
    for (const query of [
      "owner=../etc&repo=passwd&depth=beginner&voice=1",
      "owner=acme&repo=..&depth=beginner&voice=1",
      "owner=acme&repo=bad%20name&depth=beginner&voice=1",
      "owner=local&repo=other&depth=beginner&voice=1",
    ]) {
      const response = await GET(request(query));
      expect(response.status).toBe(400);
    }
  });

  it("rejects an unknown depth", async () => {
    state.sha = "abc123";
    const response = await GET(request("owner=acme&repo=widgets&depth=super&voice=1"));
    expect(response.status).toBe(400);
  });

  it("returns 404 when the file is missing", async () => {
    state.sha = "abc123";
    const response = await GET(request("owner=acme&repo=widgets&depth=expert&voice=1"));
    expect(response.status).toBe(404);
  });

  it("streams the cached mp4 with content length and no attachment by default", async () => {
    state.sha = "abc123";
    const response = await GET(request("owner=acme&repo=widgets&depth=beginner&voice=1"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("video/mp4");
    expect(response.headers.get("Content-Length")).toBe("9");
    expect(response.headers.get("Content-Disposition")).toBeNull();
    const text = await response.text();
    expect(text).toBe("mp4-bytes");
  });

  it("serves the subtitle file beside the video when kind=vtt", async () => {
    state.sha = "abc123";
    const response = await GET(request("owner=acme&repo=widgets&depth=beginner&voice=1&kind=vtt&download=1"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/vtt; charset=utf-8");
    expect(response.headers.get("Content-Disposition")).toBeNull();
    expect(await response.text()).toBe("WEBVTT\n\n");
  });

  it("adds an attachment disposition when download=1", async () => {
    state.sha = "abc123";
    const response = await GET(request("owner=acme&repo=widgets&depth=beginner&voice=1&download=1"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toBe('attachment; filename="repotour-acme-widgets-beginner.mp4"');
    await response.body?.cancel();
  });
});
