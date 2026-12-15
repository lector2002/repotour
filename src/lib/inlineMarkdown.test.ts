import { describe, expect, it } from "vitest";
import { parseInline, segmentsText, splitInlineSentences, stripInline } from "./inlineMarkdown";

describe("parseInline", () => {
  it("splits a code span out of plain text", () => {
    expect(parseInline("Use `Object.defineProperty` here")).toEqual([
      { kind: "text", value: "Use " },
      { kind: "code", value: "Object.defineProperty" },
      { kind: "text", value: " here" },
    ]);
  });

  it("splits a strong span out of plain text", () => {
    expect(parseInline("That is **bold** text")).toEqual([
      { kind: "text", value: "That is " },
      { kind: "strong", value: "bold" },
      { kind: "text", value: " text" },
    ]);
  });

  it("keeps code and strong in one pass", () => {
    expect(parseInline("`x` and **y**")).toEqual([
      { kind: "code", value: "x" },
      { kind: "text", value: " and " },
      { kind: "strong", value: "y" },
    ]);
  });

  it("keeps unmatched markers as plain text", () => {
    expect(parseInline("a lone ` backtick")).toEqual([{ kind: "text", value: "a lone ` backtick" }]);
    expect(parseInline("a lone ** marker")).toEqual([{ kind: "text", value: "a lone ** marker" }]);
  });

  it("keeps a trailing unmatched marker after a matched pair", () => {
    expect(parseInline("a `b` c ` d")).toEqual([
      { kind: "text", value: "a " },
      { kind: "code", value: "b" },
      { kind: "text", value: " c ` d" },
    ]);
  });

  it("returns nothing for empty text", () => {
    expect(parseInline("")).toEqual([]);
  });
});

describe("stripInline", () => {
  it("removes code and strong markers", () => {
    expect(stripInline("Use `Object.defineProperty` and **bold** words")).toBe(
      "Use Object.defineProperty and bold words",
    );
  });

  it("keeps plain text untouched", () => {
    expect(stripInline("No markers here.")).toBe("No markers here.");
  });

  it("keeps unmatched markers", () => {
    expect(stripInline("a lone ` and ** pair")).toBe("a lone ` and ** pair");
  });
});

describe("splitInlineSentences", () => {
  it("splits on sentence enders and keeps code and strong inside sentences", () => {
    const sentences = splitInlineSentences("First `code` here. Then **bold**. Last one!");
    expect(sentences.map(segmentsText)).toEqual(["First code here. ", "Then bold. ", "Last one!"]);
    expect(sentences[0]).toContainEqual({ kind: "code", value: "code" });
    expect(sentences[1]).toContainEqual({ kind: "strong", value: "bold" });
  });

  it("keeps a code span with periods inside one sentence", () => {
    const sentences = splitInlineSentences("See `config.json` load. Done.");
    expect(sentences.map(segmentsText)).toEqual(["See config.json load. ", "Done."]);
  });

  it("loses no characters apart from the markers", () => {
    const text = "One `two` **three**. Four! Lone ` tick";
    expect(splitInlineSentences(text).map(segmentsText).join("")).toBe(stripInline(text));
  });

  it("drops blank buckets", () => {
    expect(splitInlineSentences("")).toEqual([]);
    expect(splitInlineSentences("   ")).toEqual([]);
  });
});
