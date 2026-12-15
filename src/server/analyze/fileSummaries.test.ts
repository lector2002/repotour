import { describe, expect, it } from "vitest";
import { extractSymbols } from "@/server/ingest";
import { clampSummary, matchSymbols } from "./fileSummaries";

const code = [
  "export function alpha() {",
  "  return 1;",
  "}",
  "",
  "export class Beta {",
  "  run() {}",
  "}",
  "",
  "export const gamma = 1;",
].join("\n");

const defined = extractSymbols(code, "src/a.ts");

describe("matchSymbols", () => {
  it("maps names back to computed line numbers", () => {
    expect(matchSymbols(defined, ["Beta", "alpha"])).toEqual([
      { name: "Beta", kind: "class", line: 5 },
      { name: "alpha", kind: "function", line: 1 },
    ]);
  });

  it("drops unknown names and keeps the model order", () => {
    const result = matchSymbols(defined, ["ghost", "gamma", "alpha"]);
    expect(result.map((symbol) => symbol.name)).toEqual(["gamma", "alpha"]);
  });

  it("dedupes and caps at five symbols", () => {
    const many = Array.from({ length: 8 }, (_, index) => ({ name: `s${index}`, kind: "function" as const, line: index + 1, endLine: index + 1 }));
    const names = ["s0", "s0", "s1", "s2", "s3", "s4", "s5", "s6"];
    const result = matchSymbols(many, names);
    expect(result).toHaveLength(5);
    expect(result.map((symbol) => symbol.name)).toEqual(["s0", "s1", "s2", "s3", "s4"]);
  });

  it("returns nothing when the model names nothing known", () => {
    expect(matchSymbols(defined, [])).toEqual([]);
    expect(matchSymbols([], ["alpha"])).toEqual([]);
  });
});

describe("clampSummary", () => {
  it("keeps a short sentence as one line", () => {
    expect(clampSummary("  A  file\n that parses things.  ")).toBe("A file that parses things.");
  });

  it("caps a long sentence at 200 characters", () => {
    const long = "word ".repeat(80).trim();
    const result = clampSummary(long);
    expect(result.length).toBeLessThanOrEqual(200);
    expect(result.endsWith("…")).toBe(true);
    expect(result.startsWith("word word")).toBe(true);
  });
});
