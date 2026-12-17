import { describe, expect, it } from "vitest";
import { beatMs, estimateNarrationMs, fallbackNarrationMs, pickEnglishVoice } from "./narration";
import { languageForPath } from "./languages";
import { buildSearch, clampStep, readUrlState } from "./urlState";

describe("readUrlState", () => {
  it("reads step, depth, autoplay and voice", () => {
    expect(readUrlState({ step: "3", depth: "expert", autoplay: "1", voice: "1" })).toEqual({
      step: 3,
      depth: "expert",
      autoplay: true,
      voice: true,
    });
  });

  it("falls back to developer depth and voice off", () => {
    expect(readUrlState({})).toEqual({ step: null, depth: "developer", autoplay: false, voice: false });
  });

  it("ignores an unknown depth and a non-positive step", () => {
    expect(readUrlState({ depth: "godlike", step: "0" })).toEqual({
      step: null,
      depth: "developer",
      autoplay: false,
      voice: false,
    });
  });

  it("takes the first value of a repeated parameter", () => {
    expect(readUrlState({ step: ["2", "5"] }).step).toBe(2);
  });
});

describe("clampStep", () => {
  it("maps a 1-based step to a 0-based index inside range", () => {
    expect(clampStep(1, 5)).toBe(0);
    expect(clampStep(5, 5)).toBe(4);
    expect(clampStep(99, 5)).toBe(4);
    expect(clampStep(null, 5)).toBe(0);
  });
});

describe("buildSearch", () => {
  it("omits flags at their default and keeps the step and depth", () => {
    expect(buildSearch({ step: 2, depth: "beginner", voice: false, autoplay: false })).toBe(
      "step=2&depth=beginner",
    );
    expect(buildSearch({ step: 1, depth: "expert", voice: true, autoplay: true })).toBe(
      "step=1&depth=expert&voice=1&autoplay=1",
    );
  });
});

describe("narration timing", () => {
  it("floors at 4.5 s and scales with words", () => {
    expect(estimateNarrationMs("one two")).toBe(4500);
    expect(estimateNarrationMs(new Array(20).fill("word").join(" "))).toBe(7600);
  });

  it("arms the fallback at twice the estimate", () => {
    expect(fallbackNarrationMs("one two")).toBe(9000);
  });

  it("keeps a short video beat between 4 s and 11 s", () => {
    const words = (n: number) => new Array(n).fill("word").join(" ");
    expect(beatMs("one two")).toBe(4000);
    expect(beatMs(words(30))).toBe(6900);
    expect(beatMs(words(70))).toBe(11000);
  });

  it("prefers an English voice and the default one", () => {
    const voices = [
      { lang: "fr-FR", name: "Amelie" },
      { lang: "en-US", name: "Alex", default: true },
      { lang: "en-GB", name: "Kate" },
    ];
    expect(pickEnglishVoice(voices)?.name).toBe("Alex");
    expect(pickEnglishVoice([{ lang: "de-DE", name: "Hans" }])).toBeUndefined();
  });
});

describe("languageForPath", () => {
  it("maps common extensions and special filenames", () => {
    expect(languageForPath("src/app/page.tsx")).toBe("tsx");
    expect(languageForPath("lib/express.js")).toBe("javascript");
    expect(languageForPath("Dockerfile")).toBe("dockerfile");
    expect(languageForPath("Makefile")).toBe("makefile");
    expect(languageForPath("Readme.md")).toBe("markdown");
    expect(languageForPath("LICENSE")).toBeNull();
  });
});
