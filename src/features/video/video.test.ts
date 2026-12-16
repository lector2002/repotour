import { describe, expect, it } from "vitest";
import { extensionForMime, pickMime } from "./recordVideo";

describe("mime preference", () => {
  it("keeps the current list without audio", () => {
    expect(pickMime((mime) => mime === "video/webm")).toBe("video/webm");
    expect(pickMime((mime) => mime.includes("vp9") || mime === "video/webm")).toBe("video/webm;codecs=vp9");
    expect(pickMime((mime) => mime.includes("avc1") || mime === "video/webm")).toBe("video/mp4;codecs=avc1");
  });

  it("prefers mp4 with audio, then vp9 webm with opus, then the current list", () => {
    const all = () => true;
    expect(pickMime(all, true)).toBe("video/mp4;codecs=avc1,mp4a.40.2");
    expect(pickMime((mime) => mime !== "video/mp4;codecs=avc1,mp4a.40.2", true)).toBe("video/webm;codecs=vp9,opus");
    expect(pickMime((mime) => !mime.includes("mp4a") && !mime.includes("opus"), true)).toBe("video/mp4;codecs=avc1");
    expect(pickMime((mime) => mime === "video/webm", true)).toBe("video/webm");
  });

  it("maps a mime to a file extension", () => {
    expect(extensionForMime("video/mp4;codecs=avc1")).toBe("mp4");
    expect(extensionForMime("video/mp4;codecs=avc1,mp4a.40.2")).toBe("mp4");
    expect(extensionForMime("video/webm;codecs=vp9")).toBe("webm");
    expect(extensionForMime("video/webm;codecs=vp9,opus")).toBe("webm");
  });
});
