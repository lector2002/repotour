import { describe, expect, it } from "vitest";
import { cutTokens, dedentLines, selectFocusLines } from "./codePanel";

const measure = (text: string, size: number) => text.length * size * 0.6;
const line = (number: number, text: string, focus = false) => ({ number, focus, tokens: [{ content: text }] });

describe("selectFocusLines", () => {
  it("keeps the start of a focus line that is too long instead of replacing it", () => {
    const long = "  var app = function(req, res, next) { return handleEverythingThatComesIn(req, res, next); };";
    const result = selectFocusLines([line(37, long, true)], measure, 900);
    const text = result.lines[0]?.tokens.map((token) => token.content).join("") ?? "";
    expect(text.startsWith("var app = function")).toBe(true);
    expect(text.endsWith("…")).toBe(true);
    expect(measure(text, result.fontSize)).toBeLessThanOrEqual(900);
  });

  it("keeps the neighbour lines and cuts each line that is too wide", () => {
    const long = "x".repeat(80);
    const result = selectFocusLines([line(1, long), line(2, long, true), line(3, "ok();")], measure, 900);
    const texts = result.lines.map((entry) => entry.tokens.map((token) => token.content).join(""));
    expect(texts).toHaveLength(3);
    expect(texts[0]?.endsWith("…")).toBe(true);
    expect(texts[2]).toBe("ok();");
    texts.forEach((text) => expect(measure(text, result.fontSize)).toBeLessThanOrEqual(900));
  });

  it("removes the shared indentation of the shown lines", () => {
    const result = selectFocusLines([line(1, "    a();"), line(2, "    b();", true), line(3, "      c();")], measure, 900);
    expect(result.lines.map((entry) => entry.tokens.map((token) => token.content).join(""))).toEqual(["a();", "b();", "  c();"]);
  });
});

describe("dedentLines", () => {
  it("leaves lines without shared indentation as they are", () => {
    const lines = [line(1, "a"), line(2, "  b")];
    expect(dedentLines(lines)).toBe(lines);
  });
});

describe("cutTokens", () => {
  it("cuts inside the token that overflows and ends with an ellipsis", () => {
    const tokens = [{ content: "abc" }, { content: "defghij" }];
    const out = cutTokens(tokens, (text) => text.length, 6);
    expect(out.map((token) => token.content).join("")).toBe("abcde…");
  });
});
