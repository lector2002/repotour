export type PyImport = { module: string; dots: number; names: string[] };

const JS_FROM = /\bimport\s+(?:[\w$*{},\s]+?\s+from\s+)?["']([^"'\n]+)["']/g;
const JS_EXPORT = /\bexport\s+(?:\*|\{[^}]*\})\s*(?:as\s+[\w$]+\s*)?from\s*["']([^"'\n]+)["']/g;
const JS_REQUIRE = /\brequire\s*\(\s*["']([^"'\n]+)["']\s*\)/g;
const JS_DYNAMIC = /\bimport\s*\(\s*["']([^"'\n]+)["']\s*\)/g;

function collect(content: string, patterns: RegExp[]): string[] {
  const specs: string[] = [];
  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(content)) !== null) {
      const spec = match[1]?.trim();
      if (spec) specs.push(spec);
    }
  }
  return specs;
}

export function extractJsSpecs(content: string): string[] {
  return collect(content, [JS_FROM, JS_EXPORT, JS_REQUIRE, JS_DYNAMIC]);
}

function parseFromModule(raw: string): { module: string; dots: number } {
  const dots = /^\.*/.exec(raw)?.[0].length ?? 0;
  return { module: raw.slice(dots).replace(/\.$/, ""), dots };
}

function parseNameList(raw: string): string[] {
  return raw
    .replace(/[()\\]/g, " ")
    .split(",")
    .map((part) => part.trim().split(/\s+as\s+/)[0]?.trim() ?? "")
    .filter((name) => /^[A-Za-z_]\w*$/.test(name));
}

const PY_IMPORT = /^[ \t]*import\s+([^\n#;]+)/gm;
const PY_FROM = /^[ \t]*from\s+(\.*[\w.]*)\s+import\s+([^\n#;]+)/gm;

export function extractPyImports(content: string): PyImport[] {
  const imports: PyImport[] = [];
  PY_IMPORT.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = PY_IMPORT.exec(content)) !== null) {
    for (const part of (match[1] ?? "").split(",")) {
      const name = part.trim().split(/\s+as\s+/)[0]?.trim() ?? "";
      if (name && !name.startsWith("(")) imports.push({ module: name, dots: 0, names: [] });
    }
  }
  PY_FROM.lastIndex = 0;
  while ((match = PY_FROM.exec(content)) !== null) {
    const { module, dots } = parseFromModule(match[1] ?? "");
    imports.push({ module, dots, names: parseNameList(match[2] ?? "") });
  }
  return imports;
}

const GO_BLOCK = /\bimport\s*\(([\s\S]*?)\)/g;
const GO_SINGLE = /^[ \t]*import\s+(?:[\w.]+\s+)?"([^"]+)"/gm;
const GO_QUOTED = /"([^"]+)"/g;

export function extractGoSpecs(content: string): string[] {
  const specs: string[] = [];
  GO_BLOCK.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = GO_BLOCK.exec(content)) !== null) {
    GO_QUOTED.lastIndex = 0;
    let quoted: RegExpExecArray | null;
    while ((quoted = GO_QUOTED.exec(match[1] ?? "")) !== null) {
      if (quoted[1]) specs.push(quoted[1]);
    }
  }
  GO_SINGLE.lastIndex = 0;
  while ((match = GO_SINGLE.exec(content)) !== null) {
    if (match[1]) specs.push(match[1]);
  }
  return specs;
}

const RUBY_REQUIRE_RELATIVE = /^[ \t]*require_relative\s+['"]([^'"]+)['"]/gm;

export function extractRubySpecs(content: string): string[] {
  return collect(content, [RUBY_REQUIRE_RELATIVE]);
}

const RUST_MOD = /^[ \t]*(?:pub(?:\([^)]*\))?\s+)?mod\s+([A-Za-z_]\w*)\s*;/gm;

export function extractRustMods(content: string): string[] {
  const mods: string[] = [];
  RUST_MOD.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = RUST_MOD.exec(content)) !== null) {
    if (match[1]) mods.push(match[1]);
  }
  return mods;
}

export function goModulePath(goMod: string): string | null {
  const match = /^\s*module\s+["']?([^\s"']+)["']?/m.exec(goMod);
  return match?.[1] ?? null;
}
