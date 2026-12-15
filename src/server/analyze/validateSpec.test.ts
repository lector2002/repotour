import { describe, expect, it } from "vitest";
import type { FileSummary, ImportEdge, RepoMeta, SourceFile, TourStep } from "@/contracts";
import { countLines } from "@/server/ingest/text";
import { repairModules, repairLines, repairSteps, buildModuleEdges, mergeSupportModules, validateSpec } from "./validateSpec";

const meta: RepoMeta = {
  source: "github",
  owner: "o",
  repo: "r",
  sha: "abc",
  branch: "main",
  fileCount: 5,
  totalFiles: 8,
  fetchedAt: 1,
};

function file(path: string, content: string, score = 0): SourceFile {
  return { path, lang: "typescript", content, lines: countLines(content), size: content.length, score };
}

const appCode = ["export function start() {", "  return 1;", "}", "", "export function stop() {", "  return 0;", "}", ""].join("\n");
const utilCode = ["export function helper() {", "  return 2;", "}", ""].join("\n");

const files = [
  file("src/app.ts", appCode, 50),
  file("src/util.ts", utilCode, 10),
  file("src/extra.ts", "export const extra = 1;\n", 5),
  file("docs/guide.md", "# Guide\n", 1),
];

const summaries: FileSummary[] = files.map((entry) => ({
  path: entry.path,
  role: "core",
  summary: "does a thing",
  symbols: [],
}));

const edges: ImportEdge[] = [
  { from: "src/app.ts", to: "src/util.ts" },
  { from: "src/app.ts", to: "src/util.ts" },
  { from: "src/extra.ts", to: "src/util.ts" },
  { from: "src/util.ts", to: "src/util.ts" },
  { from: "src/app.ts", to: "src/app.ts" },
];

const rawModules = [
  { id: "app", name: "App", description: "Runs the app.", files: ["src/app.ts", "ghost.ts"] },
  { id: "util", name: "Util", description: "Helpers.", files: ["src/util.ts", "src/extra.ts"] },
  { id: "app", name: "Dup", description: "Duplicate id.", files: ["docs/guide.md"] },
];

function step(index: number, filePath: string, moduleId: string, lines: [number, number] = [1, 10], symbol?: string): TourStep {
  return {
    id: `s${index}`,
    title: `Step ${index}`,
    moduleId,
    file: filePath,
    lines,
    narration: { beginner: "b", developer: "d", expert: "e" },
    ...(symbol ? { symbol } : {}),
  };
}

const rawFlows = [
  { id: "boot", title: "Boot", summary: "How it starts.", steps: [
    { moduleId: "app", file: "src/app.ts", note: "start" },
    { moduleId: "util", file: "src/util.ts", note: "helper" },
    { moduleId: "ghost", file: "ghost.ts", note: "gone" },
  ] },
];

describe("repairModules", () => {
  it("keeps only existing paths, dedupes ids, and assigns leftovers by directory", () => {
    const { modules, owner } = repairModules(rawModules, files);
    const ids = modules.map((module) => module.id);
    expect(ids).toEqual(["app", "util", "app-2"]);
    expect(modules[0]?.files).toEqual(["src/app.ts"]);
    expect(modules[1]?.files).toEqual(["src/util.ts", "src/extra.ts"]);
    expect(owner.get("docs/guide.md")).toBe("app-2");
    expect(modules.every((module) => module.files.length > 0)).toBe(true);
  });

  it("falls back to an other module when no directory matches", () => {
    const lonely = [file("a.ts", "export const a = 1;\n")];
    const { modules, owner } = repairModules(
      [{ id: "web", name: "Web", description: "Web things.", files: ["b.ts"] }],
      lonely,
    );
    expect(owner.get("a.ts")).toBe("other");
    const other = modules.find((module) => module.id === "other");
    expect(other?.files).toEqual(["a.ts"]);
  });

  it("drops modules that end up empty", () => {
    const { modules } = repairModules(
      [{ id: "ghost", name: "Ghost", description: "Nothing real.", files: ["nope.ts"] }],
      files,
    );
    expect(modules.some((module) => module.id === "ghost")).toBe(false);
    expect(modules.every((module) => module.files.length > 0)).toBe(true);
  });
});

describe("mergeSupportModules", () => {
  it("merges three or more support modules into Tests and Examples & docs", () => {
    const merged = mergeSupportModules([
      { id: "app", name: "App", description: "Source.", files: ["lib/app.js"] },
      { id: "api-tests", name: "API tests", description: "Tests.", files: ["test/api.js", "test/support.js"] },
      { id: "fixtures", name: "Fixtures", description: "Fixtures.", files: ["test/fixtures/a.txt"] },
      { id: "examples", name: "Examples", description: "Examples.", files: ["examples/a.js", "examples/b.js"] },
      { id: "config", name: "Config", description: "Config.", files: [".github/workflows/ci.yml", "package.json"] },
    ]);
    expect(merged.map((module) => module.id)).toEqual(["app", "tests", "examples-and-docs"]);
    expect(merged[1]?.files).toEqual(["test/api.js", "test/support.js", "test/fixtures/a.txt"]);
    expect(merged[2]?.files).toEqual(["examples/a.js", "examples/b.js", ".github/workflows/ci.yml", "package.json"]);
  });

  it("leaves two support modules alone", () => {
    const modules = [
      { id: "app", name: "App", description: "Source.", files: ["lib/app.js"] },
      { id: "tests", name: "Tests", description: "Tests.", files: ["test/a.js"] },
      { id: "docs", name: "Docs", description: "Docs.", files: ["docs/guide.md"] },
    ];
    expect(mergeSupportModules(modules)).toBe(modules);
  });

  it("keeps a module whose files are mostly source", () => {
    const modules = [
      { id: "mixed", name: "Mixed", description: "Mostly source.", files: ["lib/a.js", "lib/b.js", "test/c.js"] },
      { id: "t1", name: "T1", description: "Tests.", files: ["test/a.js"] },
      { id: "t2", name: "T2", description: "Tests.", files: ["test/b.js"] },
      { id: "t3", name: "T3", description: "Tests.", files: ["test/d.js"] },
    ];
    const merged = mergeSupportModules(modules);
    expect(merged.map((module) => module.id)).toEqual(["mixed", "tests"]);
  });
});

describe("repairLines", () => {
  it("uses the computed symbol range when the symbol matches", () => {
    const result = repairLines(files[0]!, [1, 40], "stop");
    expect(result.lines).toEqual([5, 7]);
  });

  it("clamps to the file and caps the span at 40 lines when no symbol matches", () => {
    const result = repairLines(files[1]!, [0, 999]);
    expect(result.lines).toEqual([1, 3]);
    const long = file("big.ts", Array.from({ length: 100 }, (_, i) => `line ${i}`).join("\n"));
    expect(repairLines(long, [10, 200]).lines).toEqual([10, 49]);
    expect(repairLines(long, [90, 95]).lines).toEqual([90, 95]);
  });

  it("drops an unknown symbol and clamps normally", () => {
    const result = repairLines(files[1]!, [1, 2], "ghost");
    expect(result.symbol).toBeUndefined();
    expect(result.lines).toEqual([1, 2]);
  });
});

describe("repairSteps", () => {
  it("drops missing files, fixes wrong module ids, and adds edges between differing modules", () => {
    const { modules, owner } = repairModules(rawModules, files);
    const byPath = new Map(files.map((entry) => [entry.path, entry]));
    const steps = repairSteps(
      [step(1, "src/app.ts", "wrong"), step(2, "src/util.ts", "app"), step(3, "ghost.ts", "app"), step(4, "docs/guide.md", "app")],
      owner,
      byPath,
    );
    expect(steps.map((entry) => entry.file)).toEqual(["src/app.ts", "src/util.ts", "docs/guide.md"]);
    expect(steps[0]?.moduleId).toBe("app");
    expect(steps[1]?.moduleId).toBe("util");
    expect(steps[2]?.moduleId).toBe("app-2");
    expect(steps[0]?.edge).toBeUndefined();
    expect(steps[1]?.edge).toEqual({ from: "app", to: "util" });
    expect(steps[2]?.edge).toEqual({ from: "util", to: "app-2" });
    void modules;
  });
});

describe("buildModuleEdges", () => {
  it("aggregates import edges per module pair without self-loops, plus flow edges", () => {
    const { modules, owner } = repairModules(rawModules, files);
    const flows = [
      { id: "boot", title: "Boot", summary: "s", steps: [
        { moduleId: "app", file: "src/app.ts", note: "a" },
        { moduleId: "util", file: "src/util.ts", note: "b" },
        { moduleId: "util", file: "src/extra.ts", note: "c" },
      ] },
    ];
    const edgesOut = buildModuleEdges(modules, owner, edges, flows);
    const importEdges = edgesOut.filter((edge) => edge.kind === "import");
    const flowEdges = edgesOut.filter((edge) => edge.kind === "flow");
    expect(importEdges).toEqual([{ from: "app", to: "util", kind: "import", weight: 2 }]);
    expect(flowEdges).toEqual([
      { from: "app", to: "util", kind: "flow", weight: 1, label: "Boot" },
    ]);
  });
});

describe("validateSpec", () => {
  it("assembles a valid tour spec with all repairs applied", () => {
    const spec = validateSpec({
      meta,
      overview: "A repo.",
      modules: rawModules,
      flows: rawFlows,
      steps: [step(1, "src/app.ts", "app", [1, 3], "start"), step(2, "src/util.ts", "app"), step(3, "src/extra.ts", "app")],
      files,
      summaries,
      edges,
    });
    expect(spec.version).toBe(1);
    expect(spec.modules.map((module) => module.id)).toEqual(["app", "util", "app-2"]);
    expect(spec.steps).toHaveLength(3);
    expect(spec.steps[0]?.lines).toEqual([1, 4]);
    expect(spec.flows[0]?.steps).toHaveLength(2);
  });

  it("throws when fewer than 3 steps survive repair", () => {
    expect(() =>
      validateSpec({
        meta,
        overview: "A repo.",
        modules: rawModules,
        flows: rawFlows,
        steps: [step(1, "src/app.ts", "app"), step(2, "ghost.ts", "app")],
        files,
        summaries,
        edges,
      }),
    ).toThrow(/valid step/);
  });
});
