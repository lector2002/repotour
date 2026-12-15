import { extensionOf } from "./paths";
import { countLines } from "./text";

export type SymbolKind =
  | "function"
  | "class"
  | "const"
  | "method"
  | "type"
  | "struct"
  | "impl"
  | "module"
  | "trait"
  | "enum";

export type SymbolDef = { name: string; kind: SymbolKind; line: number; endLine: number };

type RawSymbol = { name: string; kind: SymbolKind; line: number };

const MAX_SPAN = 80;

const JS_PATTERNS: Array<{ re: RegExp; kind: SymbolKind }> = [
  { re: /^(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*[<(]/, kind: "function" },
  { re: /^(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/, kind: "class" },
  { re: /^(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:function|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/, kind: "function" },
  { re: /^export\s+(?:const|let|var)\s+([A-Za-z_$][\w$]*)/, kind: "const" },
  { re: /^(?:export\s+)?(?:interface|type)\s+([A-Za-z_$][\w$]*)/, kind: "type" },
  { re: /^(?:export\s+)?enum\s+([A-Za-z_$][\w$]*)/, kind: "enum" },
];

const PY_PATTERNS: Array<{ re: RegExp; kind: SymbolKind }> = [
  { re: /^(?:async\s+)?def\s+([A-Za-z_]\w*)/, kind: "function" },
  { re: /^class\s+([A-Za-z_]\w*)/, kind: "class" },
];

const GO_PATTERNS: Array<{ re: RegExp; kind: SymbolKind }> = [
  { re: /^func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)/, kind: "function" },
  { re: /^type\s+([A-Za-z_]\w*)\s+struct/, kind: "struct" },
  { re: /^type\s+([A-Za-z_]\w*)\s+interface/, kind: "type" },
  { re: /^type\s+([A-Za-z_]\w*)/, kind: "type" },
  { re: /^(?:var|const)\s+([A-Za-z_]\w*)/, kind: "const" },
];

const RS_PATTERNS: Array<{ re: RegExp; kind: SymbolKind }> = [
  { re: /^(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:unsafe\s+)?fn\s+([A-Za-z_]\w*)/, kind: "function" },
  { re: /^(?:pub(?:\([^)]*\))?\s+)?struct\s+([A-Za-z_]\w*)/, kind: "struct" },
  { re: /^(?:pub(?:\([^)]*\))?\s+)?enum\s+([A-Za-z_]\w*)/, kind: "enum" },
  { re: /^(?:pub(?:\([^)]*\))?\s+)?trait\s+([A-Za-z_]\w*)/, kind: "trait" },
  { re: /^(?:pub(?:\([^)]*\))?\s+)?mod\s+([A-Za-z_]\w*)\s*\{/, kind: "module" },
  { re: /^impl(?:<[^>]*>)?\s+(?:[\w:<>]+\s+for\s+)?([A-Za-z_]\w*)/, kind: "impl" },
];

const RB_PATTERNS: Array<{ re: RegExp; kind: SymbolKind }> = [
  { re: /^(?:def\s+(?:self\.)?)([A-Za-z_]\w*[?!=]?)/, kind: "function" },
  { re: /^(?:class|module)\s+([A-Z]\w*(?:::[A-Z]\w*)*)/, kind: "class" },
];

const JAVA_PATTERNS: Array<{ re: RegExp; kind: SymbolKind }> = [
  { re: /^(?:public|protected|private)?\s*(?:static\s+)?(?:final\s+)?(?:abstract\s+)?class\s+([A-Za-z_]\w*)/, kind: "class" },
  { re: /^(?:public|protected|private)?\s*(?:static\s+)?interface\s+([A-Za-z_]\w*)/, kind: "type" },
  { re: /^(?:public|protected|private)?\s*(?:static\s+)?enum\s+([A-Za-z_]\w*)/, kind: "enum" },
];

function patternsFor(ext: string): Array<{ re: RegExp; kind: SymbolKind }> {
  if (["ts", "tsx", "js", "jsx", "mjs", "cjs", "mts", "cts"].includes(ext)) return JS_PATTERNS;
  if (ext === "py") return PY_PATTERNS;
  if (ext === "go") return GO_PATTERNS;
  if (ext === "rs") return RS_PATTERNS;
  if (ext === "rb") return RB_PATTERNS;
  if (["java", "kt", "kts", "cs", "scala", "swift"].includes(ext)) return JAVA_PATTERNS;
  return [];
}

function scanLines(lines: string[], patterns: Array<{ re: RegExp; kind: SymbolKind }>): RawSymbol[] {
  const symbols: RawSymbol[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const rawLine = lines[index] ?? "";
    if (/^\s/.test(rawLine)) continue;
    const line = rawLine.trimEnd();
    if (!line) continue;
    for (const pattern of patterns) {
      const match = pattern.re.exec(line);
      if (match?.[1]) {
        symbols.push({ name: match[1], kind: pattern.kind, line: index + 1 });
        break;
      }
    }
  }
  return symbols;
}

export function extractSymbols(content: string, filePath: string): SymbolDef[] {
  const patterns = patternsFor(extensionOf(filePath));
  if (patterns.length === 0) return [];
  const totalLines = countLines(content);
  const raw = scanLines(content.split("\n"), patterns);

  return raw.map((symbol, index) => {
    const next = raw[index + 1];
    const naturalEnd = next ? next.line - 1 : totalLines;
    const endLine = Math.min(naturalEnd, symbol.line + MAX_SPAN);
    return { ...symbol, endLine: Math.max(endLine, symbol.line) };
  });
}
