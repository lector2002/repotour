import { joinPath } from "./paths";

export type AliasResolver = (specifier: string) => string[];

type TsConfig = {
  compilerOptions?: {
    baseUrl?: string;
    paths?: Record<string, string[]>;
  };
};

function parseJsonc(text: string): TsConfig | null {
  try {
    const stripped = text
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:])\/\/.*$/gm, "$1")
      .replace(/,(\s*[}\]])/g, "$1");
    return JSON.parse(stripped) as TsConfig;
  } catch {
    return null;
  }
}

export function createAliasResolver(files: Map<string, string>): AliasResolver {
  const configPath = files.has("tsconfig.json")
    ? "tsconfig.json"
    : files.has("jsconfig.json")
      ? "jsconfig.json"
      : null;
  const config = configPath ? parseJsonc(files.get(configPath) ?? "") : null;
  const paths = config?.compilerOptions?.paths ?? {};
  const baseUrl = config?.compilerOptions?.baseUrl ?? ".";
  const base = joinPath(baseUrl);

  const entries = Object.entries(paths)
    .map(([pattern, targets]) => ({ pattern, targets }))
    .sort((a, b) => b.pattern.length - a.pattern.length);

  return (specifier: string) => {
    const out: string[] = [];
    for (const entry of entries) {
      const star = entry.pattern.indexOf("*");
      if (star === -1) {
        if (specifier === entry.pattern) {
          for (const target of entry.targets) out.push(joinPath(base, target));
        }
        continue;
      }
      const prefix = entry.pattern.slice(0, star);
      const suffix = entry.pattern.slice(star + 1);
      if (!specifier.startsWith(prefix) || !specifier.endsWith(suffix)) continue;
      const middle = specifier.slice(prefix.length, specifier.length - suffix.length || undefined);
      for (const target of entry.targets) {
        out.push(joinPath(base, target.replace("*", middle)));
      }
    }
    return out;
  };
}
