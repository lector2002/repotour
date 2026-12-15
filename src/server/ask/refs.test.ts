import { describe, expect, it } from "vitest";
import type { SourceFile } from "@/contracts";
import { clampRange, MAX_REF_FILES, MAX_REF_SPAN, repairRefs, type RawRef } from "./refs";

function file(path: string, lines: number): SourceFile {
  return {
    path,
    lang: "typescript",
    content: new Array(lines).fill("line").join("\n"),
    lines,
    size: lines * 5,
    score: 1,
  };
}

const files = new Map([
  ["lib/express.js", file("lib/express.js", 120)],
  ["lib/application.js", file("lib/application.js", 10)],
  ["lib/router.js", file("lib/router.js", 400)],
]);

function ref(path: string, lines: [number, number], why = "because"): RawRef {
  return { file: path, lines, why };
}

describe("clampRange", () => {
  it("keeps a valid range and pulls an inverted one up to the start", () => {
    expect(clampRange(120, [10, 20])).toEqual([10, 20]);
    expect(clampRange(120, [20, 4])).toEqual([20, 20]);
  });

  it("clamps to the file bounds and caps the span", () => {
    expect(clampRange(10, [500, 900])).toEqual([10, 10]);
    expect(clampRange(120, [0, 3])).toEqual([1, 3]);
    expect(clampRange(400, [30, 300])).toEqual([30, 30 + MAX_REF_SPAN - 1]);
  });
});

describe("repairRefs", () => {
  it("drops files that are not in the repository", () => {
    const repaired = repairRefs([ref("does/not/exist.ts", [1, 2]), ref("lib/express.js", [5, 9])], files);
    expect(repaired.map((entry) => entry.file)).toEqual(["lib/express.js"]);
  });

  it("clamps the lines of a real file against its length", () => {
    const [repaired] = repairRefs([ref("lib/application.js", [1, 900])], files);
    expect(repaired?.lines).toEqual([1, 10]);
  });

  it("keeps one ref per file and preserves the model's order", () => {
    const repaired = repairRefs(
      [ref("lib/router.js", [1, 4]), ref("lib/router.js", [50, 60]), ref("lib/express.js", [36, 75])],
      files,
    );
    expect(repaired.map((entry) => `${entry.file}:${entry.lines.join("-")}`)).toEqual([
      "lib/router.js:1-4",
      "lib/express.js:36-75",
    ]);
  });

  it("caps the list and fills an empty why", () => {
    const many = ["lib/router.js", "lib/express.js", "lib/application.js"].map((path) => ref(path, [1, 2], "  "));
    const repaired = repairRefs([...many, ref("lib/router.js", [3, 4])], files);
    expect(repaired.length).toBeLessThanOrEqual(MAX_REF_FILES);
    expect(repaired[0]?.why).toBe("part of this step");
  });
});
