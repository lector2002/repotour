import { describe, expect, it } from "vitest";
import type { Module } from "@/contracts";
import { assignNames, splitModules } from "./splitModules";

function module(id: string, name: string, files: string[]): Module {
  return { id, name, description: "d", files };
}

describe("splitModules", () => {
  it("splits a 291-file Other module in a 400-file repo", () => {
    const otherFiles = [
      ...Array.from({ length: 200 }, (_, i) => `src/handlers/h${i}.py`),
      ...Array.from({ length: 91 }, (_, i) => `src/models/m${i}.py`),
    ];
    const coreFiles = Array.from({ length: 109 }, (_, i) => `lib/core${i}.ts`);
    const input = [module("other", "Other", otherFiles), module("core", "Core", coreFiles)];

    const { modules, owner } = splitModules(input, []);

    expect(modules.filter((m) => m.name.startsWith("Code")).length).toBeGreaterThan(1);
    for (const mod of modules) expect(mod.files.length).toBeLessThanOrEqual(60);
    const allFiles = modules.flatMap((m) => m.files);
    expect(allFiles.length).toBe(400);
    expect(new Set(allFiles).size).toBe(400);
    for (const filePath of allFiles) expect(owner.get(filePath)).toBeDefined();
    expect([...new Set(modules.map((m) => m.id))].length).toBe(modules.length);
  });

  it("splits a flat express-like test folder by file-name token", () => {
    const testFiles: string[] = [];
    for (let i = 0; i < 34; i += 1) testFiles.push(`test/app.${i}.js`);
    for (let i = 0; i < 34; i += 1) testFiles.push(`test/req.${i}.js`);
    for (let i = 0; i < 34; i += 1) testFiles.push(`test/res.${i}.js`);
    testFiles.push("test/utils.js");
    const libFiles = Array.from({ length: 74 }, (_, i) => `lib/lib${i}.js`);
    const input = [module("tests", "Tests", testFiles), module("lib", "Lib", libFiles)];

    const { modules } = splitModules(input, []);

    for (const mod of modules) expect(mod.files.length).toBeLessThanOrEqual(27);
    const testModules = modules.filter((m) => m.name.startsWith("Tests"));
    expect(testModules.length).toBeGreaterThanOrEqual(4);
    expect(testModules.some((m) => m.name.includes("app"))).toBe(true);
    expect(testModules.some((m) => m.name.includes("req"))).toBe(true);
    expect(testModules.some((m) => m.name.includes("res"))).toBe(true);
    expect(modules.flatMap((m) => m.files).length).toBe(177);
  });

  it("leaves a repo with fewer than 150 files unchanged", () => {
    const input = [
      module("other", "Other", Array.from({ length: 100 }, (_, i) => `src/a${i}.ts`)),
      module("core", "Core", Array.from({ length: 20 }, (_, i) => `lib/c${i}.ts`)),
    ];
    const { modules, owner } = splitModules(input, []);
    expect(modules).toBe(input);
    expect(owner.get("src/a0.ts")).toBe("other");
  });
});

function group(label: string, count: number, dir = label): { label: string; files: string[] } {
  return { label, files: Array.from({ length: count }, (_, i) => `${dir}/${label}${i}.js`) };
}

describe("splitModules names", () => {
  it("skips hidden folders and labels that repeat the base", () => {
    const names = assignNames("Examples & docs", [
      { groups: [group(".github", 5), group("lib", 3)] },
      { groups: [group("tutorial", 4), group("models", 2)] },
    ]);
    expect(names[0]).toBe("Examples & docs: lib +1");
    expect(names[1]).toBe("Examples & docs: tutorial +1");
    expect(names.join(" ")).not.toContain(".github");
  });

  it("skips a label equal to the base, ignoring case and a trailing s", () => {
    const names = assignNames("Tests", [{ groups: [group("tests", 6), group("fixtures", 2)] }]);
    expect(names[0]).toBe("Tests: fixtures +1");
  });

  it("keeps the hidden folder or the base label when nothing else is left", () => {
    expect(assignNames("Tests", [{ groups: [group("tests", 6)] }])[0]).toBe("Tests: tests");
    expect(assignNames("Core", [{ groups: [group(".github", 6)] }])[0]).toBe("Core: .github");
  });

  it("humanizes snake_case labels and truncates at a word boundary", () => {
    const names = assignNames("Code", [{ groups: [group("query_params_str_validation_extra", 5)] }]);
    const name = names[0] ?? "";
    expect(name).not.toContain("_");
    expect(name.length).toBeLessThanOrEqual(32);
    expect(name.endsWith("…")).toBe(true);
    expect(name).toBe("Code: query params str…");
  });

  it("names a duplicate bin after its next-largest group, then numbers it", () => {
    const distinct = assignNames("Examples & docs", [
      { groups: [group("tutorial", 5), group("config", 1)] },
      { groups: [group("tutorial", 5), group("models", 2)] },
    ]);
    expect(distinct).toEqual(["Examples & docs: tutorial +1", "Examples & docs: models +1"]);

    const numbered = assignNames("Examples & docs", [
      { groups: [group("tutorial", 5)] },
      { groups: [group("tutorial", 3)] },
      { groups: [group("tutorial", 2)] },
    ]);
    expect(numbered[1]).toBe("Examples & docs: tutorial 2");
    expect(numbered[2]).toBe("Examples & docs: tutorial 3");
    for (const name of numbered) expect(name.length).toBeLessThanOrEqual(32);
  });

  it("gives every split module a unique readable name", () => {
    const files = [
      ...Array.from({ length: 30 }, (_, i) => `.github/workflows/w${i}.yml`),
      ...Array.from({ length: 30 }, (_, i) => `docs/guide${i}.md`),
      ...Array.from({ length: 30 }, (_, i) => `tests/unit/u${i}.js`),
      ...Array.from({ length: 30 }, (_, i) => `lib/util${i}.js`),
      ...Array.from({ length: 30 }, (_, i) => `lib/core${i}.js`),
    ];
    const input = [module("support", "Examples & docs", files)];
    const { modules } = splitModules(input, []);
    expect(modules.length).toBeGreaterThan(1);
    expect(new Set(modules.map((m) => m.name)).size).toBe(modules.length);
    expect(new Set(modules.map((m) => m.id)).size).toBe(modules.length);
    for (const mod of modules) expect(mod.name.length).toBeLessThanOrEqual(32);
  });
});

describe("splitModules base names", () => {
  it("names a doc-example Other after examples, not code", () => {
    const exampleFiles = Array.from({ length: 10 }, (_, topic) =>
      Array.from({ length: 20 }, (_, i) => `docs_src/topic${topic}/tutorial${i}.py`),
    ).flat();
    const libFiles = Array.from({ length: 200 }, (_, i) => `fastapi/mod${i}.py`);
    const input = [module("library", "Library", libFiles), module("other", "Other", exampleFiles)];

    const { modules, owner } = splitModules(input, []);

    const exampleBins = modules.filter((m) => m.files.some((filePath) => filePath.startsWith("docs_src/")));
    expect(exampleBins.length).toBeGreaterThan(1);
    for (const bin of exampleBins) expect(bin.name.startsWith("Examples & docs")).toBe(true);
    expect(modules.some((m) => m.name.startsWith("Code"))).toBe(false);
    expect(modules.flatMap((m) => m.files).length).toBe(400);
    expect(owner.get("docs_src/topic0/tutorial0.py")).toBeDefined();
  });
});
