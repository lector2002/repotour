import { describe, expect, it } from "vitest";
import type { SourceFile, TourSpec } from "@/contracts";
import { outlineFiles, outlineLines } from "./outline";

function file(path: string, lines: string[], score = 1): SourceFile {
  const content = lines.join("\n");
  return { path, lang: "ts", content, lines: lines.length, size: content.length, score };
}

function spec(files: SourceFile[]): TourSpec {
  return {
    version: 1,
    meta: { source: "github", owner: "acme", repo: "widgets", sha: "abc", branch: "main", fileCount: files.length, totalFiles: files.length, fetchedAt: 0 },
    overview: "A tiny app.",
    modules: [
      { id: "front", name: "Front", description: "Front door.", files: [files[0]?.path ?? "src/index.ts"] },
      { id: "routes", name: "Routes", description: "Routes.", files: [files[1]?.path ?? "src/routes.ts"] },
      { id: "tests-suite", name: "Tests", description: "Tests.", files: [files[2]?.path ?? "src/routes.test.ts"] },
    ],
    moduleEdges: [],
    flows: [
      {
        id: "request",
        title: "A request",
        summary: "One request.",
        steps: [
          { moduleId: "front", file: files[0]?.path ?? "src/index.ts", note: "Starts." },
          { moduleId: "routes", file: files[1]?.path ?? "src/routes.ts", note: "Picks a route." },
        ],
      },
    ],
    steps: [
      {
        id: "step-1",
        title: "Start",
        moduleId: "front",
        file: files[0]?.path ?? "src/index.ts",
        lines: [1, 4],
        narration: { beginner: "a", developer: "b", expert: "c" },
      },
    ],
    files: [],
  };
}

describe("outlineLines", () => {
  it("lists numbered definition lines and skips blank and plain lines", () => {
    const source = file("src/a.ts", [
      "import x from 'y';",
      "",
      "export function start() {",
      "  return 1;",
      "}",
      "export const run = () => start();",
      "class Widget {",
    ]);
    expect(outlineLines(source)).toEqual([
      "3| export function start() {",
      "6| export const run = () => start();",
      "7| class Widget {",
    ]);
  });

  it("trims long lines to 160 characters and stops at 40 entries", () => {
    const long = file("src/b.ts", ["export function " + "x".repeat(300), ...Array.from({ length: 50 }, (_, index) => `export function f${index}() {}`)]);
    const out = outlineLines(long);
    expect(out.length).toBe(40);
    expect(out[0]!.length).toBeLessThanOrEqual(164);
  });
});

describe("outlineFiles", () => {
  it("takes flow module files and tour step files, skipping tests modules and missing files", () => {
    const files = [
      file("src/index.ts", ["export function start() {}"], 1),
      file("src/routes.ts", ["export function pick() {}"], 3),
      file("src/routes.test.ts", ["export function t() {}"], 9),
    ];
    const out = outlineFiles(spec(files), files);
    expect(out.map((entry) => entry.path)).toEqual(["src/routes.ts", "src/index.ts"]);
  });

  it("puts source files before docs and keeps at most 12 files", () => {
    const many = Array.from({ length: 15 }, (_, index) => file(`src/m${index}.ts`, [`export function f${index}() {}`], index));
    const docs = file("docs/guide.md", ["# Guide", "export function x() {}"], 100);
    const all = [...many, docs];
    const big = spec(all);
    big.modules[0]!.files = many.map((entry) => entry.path);
    big.flows[0]!.steps[0]!.file = many[0]!.path;
    big.steps[0]!.file = many[0]!.path;
    const out = outlineFiles(big, all);
    expect(out).toHaveLength(12);
    expect(out.some((entry) => entry.path === "docs/guide.md")).toBe(false);
  });
});
