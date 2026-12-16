import { describe, expect, it } from "vitest";
import { toVtt } from "./subtitles";

describe("toVtt", () => {
  it("writes one cue per slot that has text, timed by the slot", () => {
    const vtt = toVtt(
      [{ key: "title", text: "A web  framework." }, { key: "part-0", text: "Starts the app." }],
      [
        { key: "title", startMs: 400, durationMs: 5600, spoken: true },
        { key: "part-0", startMs: 61_250, durationMs: 3000, spoken: false },
        { key: "recap", startMs: 70_000, durationMs: 4000, spoken: false },
      ],
    );
    expect(vtt.startsWith("WEBVTT\n\n")).toBe(true);
    expect(vtt).toContain("00:00:00.400 --> 00:00:06.000\nA web framework.");
    expect(vtt).toContain("00:01:01.250 --> 00:01:04.250\nStarts the app.");
    expect(vtt).not.toContain("00:01:10.000");
  });

  it("keeps a cue arrow inside the text from breaking the file", () => {
    expect(toVtt([{ key: "a", text: "x --> y" }], [{ key: "a", startMs: 0, durationMs: 1000, spoken: true }])).toContain("x -> y");
  });
});
