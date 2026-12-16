import { describe, expect, it } from "vitest";
import { dialogPhase, progressText, videoFileUrl } from "./phase";

describe("dialogPhase", () => {
  it("maps preparing phases to preparing", () => {
    expect(dialogPhase("script")).toBe("preparing");
    expect(dialogPhase("voice")).toBe("preparing");
    expect(dialogPhase("stage")).toBe("preparing");
  });

  it("maps frames and encode to recording", () => {
    expect(dialogPhase("frames")).toBe("recording");
    expect(dialogPhase("encode")).toBe("recording");
  });

  it("maps done and error", () => {
    expect(dialogPhase("done")).toBe("done");
    expect(dialogPhase("error")).toBe("error");
  });
});

describe("progressText", () => {
  it("uses plain words for each phase", () => {
    expect(progressText("script", 0, 0)).toBe("Writing the script with Nexus…");
    expect(progressText("voice", 0, 0)).toBe("Recording the voice…");
    expect(progressText("stage", 0, 0)).toBe("Building the 3D scene…");
    expect(progressText("frames", 812, 2550)).toBe("Drawing frame 812 of 2550");
    expect(progressText("encode", 0, 0)).toBe("Encoding…");
  });

  it("clamps the frame count to the total", () => {
    expect(progressText("frames", 3000, 2550)).toBe("Drawing frame 2550 of 2550");
  });
});

describe("videoFileUrl", () => {
  it("builds the same origin url with optional download", () => {
    expect(videoFileUrl({ owner: "acme", repo: "widgets", depth: "beginner", voice: true })).toBe(
      "/api/video-file?owner=acme&repo=widgets&depth=beginner&voice=1",
    );
    expect(videoFileUrl({ owner: "acme", repo: "widgets", depth: "expert", voice: false, download: true })).toBe(
      "/api/video-file?owner=acme&repo=widgets&depth=expert&voice=0&download=1",
    );
  });

  it("points at the subtitle file when asked", () => {
    expect(videoFileUrl({ owner: "acme", repo: "widgets", depth: "beginner", voice: true, subtitles: true })).toBe(
      "/api/video-file?owner=acme&repo=widgets&depth=beginner&voice=1&kind=vtt",
    );
  });
});
