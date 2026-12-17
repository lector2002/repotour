import type { SourceFile, TourSpec } from "@/contracts";
import { isSourcePath } from "@/server/ingest/classify";

const MAX_EXCERPT_LINES = 40;
const MAX_OUTLINE_FILES = 12;

const DEFINITION_PATTERNS: RegExp[] = [
  /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*[A-Za-z_$][\w$]*\s*[<(]/,
  /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?(?:public\s+|protected\s+|private\s+)?(?:static\s+|final\s+)*(?:class|struct|enum|interface|trait|impl|module)\s+[A-Za-z_$]/,
  /^\s*(?:export\s+)?(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*(?::[^=]+)?=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/,
  /^\s*(?:[A-Za-z_$][\w$]*\.)+[A-Za-z_$][\w$]*\s*=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/,
  /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:unsafe\s+)?fn\s+[A-Za-z_]/,
  /^\s*(?:async\s+)?def\s+[A-Za-z_]/,
  /^\s*func\s+(?:\([^)]*\)\s*)?[A-Za-z_]/,
  /^\s*(?:static\s+)?(?:async\s+)?(?:get\s+|set\s+)?(?!if\b|for\b|while\b|switch\b|catch\b|else\b|return\b|function\b)[A-Za-z_$][\w$]*\s*\([^)]*\)\s*(?::\s*[^{]+)?\{\s*$/,
  /^\s*(?:public|protected|private)\s+(?:static\s+)?(?:final\s+)?[\w<>[\],\s]+\s+[A-Za-z_]\w*\s*\([^)]*\)\s*\{/,
];

function fileMap(files: SourceFile[]): Map<string, SourceFile> {
  return new Map(files.map((file) => [file.path, file]));
}

function isSourceModule(module: { id: string; name: string }): boolean {
  return (
    !module.id.startsWith("tests-") &&
    !module.id.startsWith("examples-docs-") &&
    !module.name.startsWith("Tests") &&
    !module.name.startsWith("Examples")
  );
}

export function outlineLines(file: SourceFile): string[] {
  const lines = file.content.split("\n");
  const out: string[] = [];
  for (let index = 0; index < lines.length && out.length < MAX_EXCERPT_LINES; index += 1) {
    const text = (lines[index] ?? "").trimEnd();
    if (!text.trim()) continue;
    if (DEFINITION_PATTERNS.some((pattern) => pattern.test(text))) {
      out.push(`${index + 1}| ${text.slice(0, 160)}`);
    }
  }
  return out;
}

export function outlineFiles(spec: TourSpec, files: SourceFile[]): SourceFile[] {
  const byPath = fileMap(files);
  const moduleById = new Map(spec.modules.map((module) => [module.id, module]));
  const paths = new Set<string>();
  for (const flow of spec.flows) {
    for (const stop of flow.steps) {
      const module = moduleById.get(stop.moduleId);
      if (module && isSourceModule(module)) {
        for (const filePath of module.files) paths.add(filePath);
      }
    }
  }
  for (const step of spec.steps) paths.add(step.file);

  return [...paths]
    .map((filePath) => byPath.get(filePath))
    .filter((file): file is SourceFile => Boolean(file))
    .sort((a, b) => {
      const sourceA = isSourcePath(a.path) ? 0 : 1;
      const sourceB = isSourcePath(b.path) ? 0 : 1;
      return sourceA - sourceB || b.score - a.score || a.path.localeCompare(b.path);
    })
    .slice(0, MAX_OUTLINE_FILES);
}
