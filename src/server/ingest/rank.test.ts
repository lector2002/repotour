import { describe, expect, it } from "vitest";
import type { ImportEdge } from "@/contracts";
import { MAX_RANKED_FILES, directoryPenalty, isSupportPath, mainPackageDir, packageEntryTargets, rankFiles, topRanked } from "./rank";

function score(
  paths: string[],
  contents: Record<string, string> = {},
  edges: ImportEdge[] = [],
  repoName?: string,
): Map<string, number> {
  return rankFiles({ paths, content: new Map(Object.entries(contents)), edges, repoName });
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
    const withEdges = score(["a.ts", "b.ts", "c.ts"], {}, edges);
    const withoutEdges = score(["a.ts", "b.ts", "c.ts"], {});
    expect((withEdges.get("b.ts") ?? 0) - (withoutEdges.get("b.ts") ?? 0)).toBe(6);
    expect(withEdges.get("a.ts")).toBe(withoutEdges.get("a.ts"));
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
    expect(scores.get("pkg/__init__.py")).toBeGreaterThan(scores.get("pkg/core.py") ?? 0);
    expect(scores.get("setup.py")).toBeGreaterThan(0);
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

describe("ranking: support files do not vote", () => {
  const supportImporters = [
    "test/app.js",
    "test/app.test.js",
    "test/support/utils.js",
    "examples/hello/index.js",
    "examples/mvc/db.js",
    "docs/guide.js",
  ];

  it("ignores in-degree from tests, examples, and docs", () => {
    const edges: ImportEdge[] = supportImporters.map((from) => ({ from, to: "lib/application.js" }));
    const withEdges = score(["lib/application.js", ...supportImporters], {}, edges);
    const withoutEdges = score(["lib/application.js", ...supportImporters], {});
    expect(withEdges.get("lib/application.js")).toBe(withoutEdges.get("lib/application.js"));
  });

  it("still counts in-degree from real source files", () => {
    const edges: ImportEdge[] = [
      { from: "lib/express.js", to: "lib/application.js" },
      { from: "index.js", to: "lib/application.js" },
    ];
    const scores = score(["lib/application.js", "lib/express.js", "index.js"], {}, edges);
    expect(scores.get("lib/application.js")).toBeGreaterThanOrEqual(6);
  });

  it("reproduces the express regression: core lib files outrank the test-fed entry", () => {
    const paths = [
      "index.js",
      "lib/application.js",
      "lib/express.js",
      "lib/request.js",
      "lib/response.js",
      "lib/utils.js",
      "test/app.js",
      "test/app.locals.js",
      "test/support/utils.js",
      "examples/hello/index.js",
      ".github/workflows/ci.yml",
    ];
    const edges: ImportEdge[] = paths
      .filter((p) => p.startsWith("test/") || p.startsWith("examples/"))
      .map((from) => ({ from, to: "index.js" }));
    edges.push({ from: "lib/express.js", to: "lib/application.js" });

    const scores = score(paths, {}, edges);
    const ranked = topRanked(scores);
    const top10 = ranked.slice(0, 10);

    expect(top10).toEqual(
      expect.arrayContaining(["lib/application.js", "lib/express.js", "lib/request.js", "lib/response.js"]),
    );
    expect(ranked.indexOf("index.js")).toBeLessThan(ranked.indexOf("test/app.js"));
    expect(ranked.indexOf(".github/workflows/ci.yml")).toBeGreaterThan(ranked.indexOf("test/app.js"));
  });

  it("keeps every source file above every test, example, and CI file", () => {
    const paths = [
      "lib/a.js",
      "lib/b.js",
      "src/c.ts",
      "test/a.test.js",
      "tests/b.py",
      "examples/x/main.js",
      "docs/y.ts",
      ".github/workflows/ci.yml",
      ".eslintrc.yml",
    ];
    const ranked = topRanked(score(paths));
    const lastSource = Math.max(
      ...["lib/a.js", "lib/b.js", "src/c.ts"].map((p) => ranked.indexOf(p)),
    );
    const firstSupport = Math.min(
      ...["test/a.test.js", "tests/b.py", "examples/x/main.js", "docs/y.ts", ".github/workflows/ci.yml", ".eslintrc.yml"].map(
        (p) => ranked.indexOf(p),
      ),
    );
    expect(lastSource).toBeLessThan(firstSupport);
  });
});

describe("ranking: CI and config files sink", () => {
  it("penalizes .github, dotfiles, and CI configs", () => {
    expect(directoryPenalty(".github/workflows/ci.yml")).toBeLessThan(-50);
    expect(directoryPenalty(".eslintrc.yml")).toBeLessThan(-50);
    expect(directoryPenalty("Jenkinsfile")).toBeLessThan(-50);
    expect(directoryPenalty(".travis.yml")).toBeLessThan(-50);
  });

  it("ranks a core source file above package.json and CI configs", () => {
    const scores = score(["lib/core.js", "package.json", ".github/workflows/ci.yml", ".eslintrc.yml"]);
    const ranked = topRanked(scores);
    expect(ranked[0]).toBe("lib/core.js");
  });
});

describe("ranking: source base bonus", () => {
  it("gives code under the main package dir a bonus over loose config", () => {
    const scores = score(["lib/core.js", "config.yaml", "webpack.config.js"]);
    expect(scores.get("lib/core.js")).toBeGreaterThan(scores.get("config.yaml") ?? 0);
    expect(scores.get("lib/core.js")).toBeGreaterThan(scores.get("webpack.config.js") ?? 0);
  });

  it("gives code under src/ a bonus too", () => {
    const scores = score(["src/core.ts", "tsconfig.json"]);
    expect(scores.get("src/core.ts")).toBeGreaterThan(scores.get("tsconfig.json") ?? 0);
  });

  it("gives no source bonus to tests, examples, docs, or CI", () => {
    const scores = score(["test/core.ts", "examples/core.ts", "docs/core.ts", ".github/core.ts"]);
    for (const value of scores.values()) expect(value).toBeLessThan(0);
  });
});

describe("ranking: fastapi-like repos pick the real package", () => {
  const fastapiFiles = Array.from({ length: 40 }, (_, index) => `fastapi/mod${index}.py`);
  const docsFiles = Array.from({ length: 300 }, (_, index) => `docs_src/tutorial/mod${index}.py`);
  const paths = [...fastapiFiles, ...docsFiles];

  it("treats docs_src as a support folder", () => {
    expect(mainPackageDir(paths, "fastapi")).toBe("fastapi");
    expect(isSupportPath("docs_src/tutorial/mod0.py")).toBe(true);
  });

  it("keeps all 40 package files in the top 60", () => {
    const scores = score(paths, {}, [], "fastapi");
    const top = topRanked(scores, 60);
    for (const filePath of fastapiFiles) expect(top).toContain(filePath);
  });

  it("prefers a top folder named after the repo over a larger one", () => {
    expect(mainPackageDir(["extra/a.py", "extra/b.py", "extra/c.py", "my-pkg/d.py"], "my_pkg")).toBe("my-pkg");
  });
});
