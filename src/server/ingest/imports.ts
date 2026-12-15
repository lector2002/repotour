import type { ImportEdge } from "@/contracts";
import { createAliasResolver } from "./aliases";
import { dirname, extensionOf, joinPath } from "./paths";
import { createIndex, swapScriptExtension, type PathIndex } from "./resolve";
import {
  extractGoSpecs,
  extractJsSpecs,
  extractPyImports,
  extractRubySpecs,
  extractRustMods,
  goModulePath,
  type PyImport,
} from "./specs";

const JS_EXTS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts", ".json"];
const JS_INDEXES = ["index.ts", "index.tsx", "index.js", "index.jsx", "index.mjs", "index.cjs"];
const PY_INDEXES = ["__init__.py"];
const RUBY_EXTS = [".rb"];

export type ImportGraphInput = {
  paths: string[];
  content: Map<string, string>;
  goMod?: string | null;
};

function scriptLanguage(filePath: string): "js" | "py" | "go" | "rb" | "rs" | null {
  const ext = extensionOf(filePath);
  if (["ts", "tsx", "js", "jsx", "mjs", "cjs", "mts", "cts"].includes(ext)) return "js";
  if (ext === "py") return "py";
  if (ext === "go") return "go";
  if (ext === "rb") return "rb";
  if (ext === "rs") return "rs";
  return null;
}

function resolveJsSpec(spec: string, from: string, index: PathIndex, aliases: ReturnType<typeof createAliasResolver>): string | null {
  const candidates: string[] = [];
  if (spec.startsWith(".")) {
    candidates.push(joinPath(dirname(from), spec));
  } else if (spec.startsWith("@/") || spec.startsWith("~/")) {
    candidates.push(joinPath(spec.slice(2)));
    for (const aliasPath of aliases(spec)) candidates.push(aliasPath);
  } else if (!spec.startsWith("/")) {
    for (const aliasPath of aliases(spec)) candidates.push(aliasPath);
  }
  const swapped = swapScriptExtension(spec);
  if (swapped && spec.startsWith(".")) candidates.push(joinPath(dirname(from), swapped));

  for (const candidate of candidates) {
    const resolved = index.resolveFrom(candidate, JS_EXTS, JS_INDEXES);
    if (resolved) return resolved;
  }
  return null;
}

const PY_SOURCE_ROOTS = ["", "src", "lib", "python"];

function pythonModuleCandidates(from: string, entry: PyImport, index: PathIndex): string[] {
  const fromDir = dirname(from);
  const segments = entry.module ? entry.module.split(".").filter(Boolean) : [];
  const bases: string[] = [];
  if (entry.dots > 0) {
    const up = "../".repeat(entry.dots - 1);
    bases.push(joinPath(fromDir, up, segments.join("/")));
  } else if (segments.length > 0) {
    for (const root of PY_SOURCE_ROOTS) bases.push(joinPath(root, segments.join("/")));
  }
  return [...new Set(bases)];
}

function resolvePython(from: string, entry: PyImport, index: PathIndex): string[] {
  const out: string[] = [];
  for (const base of pythonModuleCandidates(from, entry, index)) {
    const module = index.resolveFrom(base, [".py"], PY_INDEXES);
    if (module) out.push(module);
    for (const name of entry.names) {
      const sub = index.resolveFrom(joinPath(base, name), [".py"], PY_INDEXES);
      if (sub) out.push(sub);
    }
  }
  return [...new Set(out)];
}

function resolveGo(from: string, spec: string, modulePath: string | null, index: PathIndex): string | null {
  if (!modulePath) return null;
  if (spec !== modulePath && !spec.startsWith(`${modulePath}/`)) return null;
  const relative = spec.slice(modulePath.length).replace(/^\//, "");
  if (!relative) return null;
  const resolved = index.resolveFrom(relative, [".go"], []);
  if (resolved) return resolved;
  const siblings = index.filesUnder(relative).filter((file) => file.endsWith(".go"));
  if (siblings.length === 0) return null;
  return siblings.includes(from) ? (siblings.find((file) => file !== from) ?? siblings[0] ?? null) : (siblings[0] ?? null);
}

function resolveRuby(from: string, spec: string, index: PathIndex): string | null {
  return index.resolveFrom(joinPath(dirname(from), spec), RUBY_EXTS, ["index.rb"]);
}

function rustModuleBase(from: string): string {
  const dir = dirname(from);
  const stem = from.slice(from.lastIndexOf("/") + 1, -3);
  const isModRoot = stem === "mod" || stem === "lib" || stem === "main";
  return isModRoot ? dir : joinPath(dir, stem);
}

function rustModPaths(from: string, name: string, index: PathIndex): string[] {
  const base = rustModuleBase(from);
  return [joinPath(base, `${name}.rs`), joinPath(base, name, "mod.rs")].filter((path) => index.has(path));
}

function pushEdge(edges: Map<string, ImportEdge>, from: string, to: string): void {
  if (from === to) return;
  const key = `${from}\u0000${to}`;
  if (!edges.has(key)) edges.set(key, { from, to });
}

export function buildImportGraph(input: ImportGraphInput): ImportEdge[] {
  const index = createIndex(input.paths);
  const aliases = createAliasResolver(input.content);
  const modulePath = input.goMod ? goModulePath(input.goMod) : null;
  const edges = new Map<string, ImportEdge>();

  for (const from of input.paths) {
    const content = input.content.get(from) ?? "";
    const language = scriptLanguage(from);
    if (!language) continue;

    if (language === "js") {
      for (const spec of extractJsSpecs(content)) {
        const to = resolveJsSpec(spec, from, index, aliases);
        if (to) pushEdge(edges, from, to);
      }
    } else if (language === "py") {
      for (const entry of extractPyImports(content)) {
        for (const to of resolvePython(from, entry, index)) pushEdge(edges, from, to);
      }
    } else if (language === "go") {
      for (const spec of extractGoSpecs(content)) {
        const to = resolveGo(from, spec, modulePath, index);
        if (to) pushEdge(edges, from, to);
      }
    } else if (language === "rb") {
      for (const spec of extractRubySpecs(content)) {
        const to = resolveRuby(from, spec, index);
        if (to) pushEdge(edges, from, to);
      }
    } else if (language === "rs") {
      for (const name of extractRustMods(content)) {
        for (const to of rustModPaths(from, name, index)) pushEdge(edges, from, to);
      }
    }
  }

  return [...edges.values()];
}
