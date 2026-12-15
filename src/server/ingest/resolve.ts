import { dirname, joinPath } from "./paths";

export type PathIndex = {
  paths: string[];
  roots: string[];
  has: (filePath: string) => boolean;
  resolveFrom: (base: string, extensions: string[], indexNames: string[]) => string | null;
  filesUnder: (dir: string) => string[];
};

function candidatesFor(base: string, extensions: string[], indexNames: string[]): string[] {
  const out = [base];
  for (const ext of extensions) out.push(`${base}${ext}`);
  for (const indexName of indexNames) out.push(joinPath(base, indexName));
  return out;
}

export function createIndex(paths: string[]): PathIndex {
  const set = new Set(paths);
  const filesByDir = new Map<string, string[]>();
  const rootSet = new Set<string>([""]);

  for (const filePath of paths) {
    const dir = dirname(filePath);
    const list = filesByDir.get(dir);
    if (list) list.push(filePath);
    else filesByDir.set(dir, [filePath]);
    const segments = dir ? dir.split("/") : [];
    for (let index = 1; index <= Math.min(segments.length, 2); index += 1) {
      rootSet.add(segments.slice(0, index).join("/"));
    }
  }

  const roots = [...rootSet].sort((a, b) => a.length - b.length);

  return {
    paths,
    roots,
    has: (filePath) => set.has(filePath),
    resolveFrom(base, extensions, indexNames) {
      const normalized = joinPath(base);
      for (const candidate of candidatesFor(normalized, extensions, indexNames)) {
        if (set.has(candidate)) return candidate;
      }
      return null;
    },
    filesUnder(dir) {
      return filesByDir.get(joinPath(dir)) ?? [];
    },
  };
}

export function swapScriptExtension(specifier: string): string | null {
  const match = /\.(js|jsx|mjs|cjs)$/.exec(specifier);
  if (!match) return null;
  const stem = specifier.slice(0, specifier.length - match[0].length);
  return stem;
}
