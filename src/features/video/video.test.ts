import { describe, expect, it } from "vitest";
import { CODE_WINDOW_LINES, windowAround } from "./codeWindow";
import { extensionForMime, pickMime } from "./recordVideo";

describe("windowAround", () => {
  it("centers an 18 line window just above the highlight", () => {
    expect(CODE_WINDOW_LINES).toBe(18);
    expect(windowAround([40, 44], 200)).toEqual({ start: 34, end: 51 });
  });

  it("starts at line one near the top of a file", () => {
    expect(windowAround([2, 3], 200)).toEqual({ start: 1, end: 18 });
  });

  it("stops at the end of a short file", () => {
    expect(windowAround([9, 10], 12)).toEqual({ start: 1, end: 12 });
    expect(windowAround([30, 31], 33)).toEqual({ start: 16, end: 33 });
  });
});

describe("mime preference", () => {
  it("prefers mp4, then vp9 webm, then plain webm", () => {
    expect(pickMime((mime) => mime === "video/webm")).toBe("video/webm");
    expect(pickMime((mime) => mime.includes("vp9") || mime === "video/webm")).toBe("video/webm;codecs=vp9");
    expect(pickMime((mime) => mime.includes("avc1") || mime === "video/webm")).toBe("video/mp4;codecs=avc1");
  });

  it("maps a mime to a file extension", () => {
    expect(extensionForMime("video/mp4;codecs=avc1")).toBe("mp4");
    expect(extensionForMime("video/webm;codecs=vp9")).toBe("webm");
  });
});
