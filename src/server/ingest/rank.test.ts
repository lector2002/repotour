import { describe, expect, it } from "vitest";
import type { ImportEdge } from "@/contracts";
import { MAX_RANKED_FILES, directoryPenalty, packageEntryTargets, rankFiles, topRanked } from "./rank";

function score(paths: string[], contents: Record<string, string> = {}, edges: ImportEdge[] = []): Map<string, number> {
  return rankFiles({ paths, content: new Map(Object.entries(contents)), edges });
}

function order(scores: Map<string, number>): string[] {
  return topRanked(scores).filter((path) => scores.get(path) !== undefined);
}

describe("packageEntryTargets", () => {
  it("reads main, bin, and exports targets", () => {
    const json = JSON.stringify({
      main: "./dist/index.js",
      bin: { tool: "bin/cli.js" },
      exports: { ".": { import: "./src/index.ts" } },
    });
    expect([...packageEntryTargets(json)]).toEqual(expect.arrayContaining(["dist/index.js", "bin/cli.js", "src/index.ts"]));
  });

  it("returns nothing for invalid JSON", () => {
    expect(packageEntryTargets("{ not json").size).toBe(0);
  });
});

describe("ranking", () => {
  it("gives package.json entry targets the biggest bonus", () => {
    const scores = score(
      ["package.json", "src/index.ts", "src/util.ts"],
      { "package.json": JSON.stringify({ main: "./src/index.ts" }) },
    );
    expect(scores.get("src/index.ts")).toBeGreaterThan(scores.get("src/util.ts") ?? 0);
  });

  it("adds 3 points per incoming import", () => {
    const edges: ImportEdge[] = [
      { from: "a.ts", to: "b.ts" },
      { from: "c.ts", to: "b.ts" },
    ];
    const scores = score(["a.ts", "b.ts", "c.ts"], {}, edges);
    expect(scores.get("b.ts")).toBe(6);
    expect(scores.get("a.ts")).toBe(0);
  });

  it("boosts a root README", () => {
    const scores = score(["README.md", "lib/thing.ts"]);
    expect(scores.get("README.md")).toBeGreaterThan(scores.get("lib/thing.ts") ?? 0);
  });

  it("penalizes tests, examples, and docs directories", () => {
    expect(directoryPenalty("test/unit/a.ts")).toBeLessThan(0);
    expect(directoryPenalty("examples/demo/a.ts")).toBeLessThan(0);
    expect(directoryPenalty("docs/guide.ts")).toBeLessThan(0);
    expect(directoryPenalty("src/core/a.ts")).toBe(0);
  });

  it("penalizes deeper paths", () => {
    const scores = score(["src/a.ts", "src/deep/nested/b.ts"]);
    expect(scores.get("src/a.ts")).toBeGreaterThan(scores.get("src/deep/nested/b.ts") ?? 0);
  });

  it("ranks the entry above examples and tests", () => {
    const scores = score(
      ["index.js", "lib/app.js", "examples/hello/index.js", "test/app.test.js", "README.md"],
      { "index.js": "", "lib/app.js": "", "examples/hello/index.js": "", "test/app.test.js": "", "README.md": "" },
    );
    const ranked = order(scores);
    expect(ranked[0]).toBe("index.js");
    expect(ranked.indexOf("lib/app.js")).toBeLessThan(ranked.indexOf("examples/hello/index.js"));
    expect(ranked.indexOf("lib/app.js")).toBeLessThan(ranked.indexOf("test/app.test.js"));
  });

  it("recognizes Python entry points", () => {
    const scores = score(["pkg/__init__.py", "pkg/core.py", "setup.py", "pkg/__main__.py"]);
    expect(scores.get("pkg/__main__.py")).toBeGreaterThan(scores.get("pkg/core.py") ?? 0);
    expect(scores.get("setup.py")).toBeGreaterThan(scores.get("pkg/core.py") ?? 0);
  });

  it("keeps at most 400 files", () => {
    const paths = Array.from({ length: 450 }, (_, i) => `src/file-${i}.ts`);
    const ranked = topRanked(score(paths));
    expect(ranked).toHaveLength(MAX_RANKED_FILES);
  });

  it("breaks score ties by path", () => {
    const ranked = topRanked(score(["b.ts", "a.ts", "c.ts"]));
    expect(ranked).toEqual(["a.ts", "b.ts", "c.ts"]);
  });

  it("prefers source code over config files when scores tie", () => {
    const ranked = topRanked(score(["main.go", "config.yaml", ".golangci.yml", "notes.md"]));
    expect(ranked[0]).toBe("main.go");
    expect(ranked.indexOf("config.yaml")).toBeLessThan(ranked.indexOf(".golangci.yml"));
  });
});
