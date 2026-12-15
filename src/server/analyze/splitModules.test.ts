import { describe, expect, it } from "vitest";
import type { Module } from "@/contracts";
import { splitModules } from "./splitModules";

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
