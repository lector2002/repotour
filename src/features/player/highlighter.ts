import { createHighlighterCore, type HighlighterCore, type ThemedToken } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import githubDarkDefault from "shiki/themes/github-dark-default.mjs";
import type { LanguageRegistration } from "shiki";

const THEME = "github-dark-default";

const theme = {
  ...githubDarkDefault,
  colors: { ...(githubDarkDefault.colors ?? {}), "editor.background": "#0d1117" },
};

type Loader = () => Promise<LanguageRegistration[]>;

const LOADERS: Record<string, Loader> = {
  typescript: () => import("shiki/langs/typescript.mjs").then((mod) => mod.default),
  tsx: () => import("shiki/langs/tsx.mjs").then((mod) => mod.default),
  javascript: () => import("shiki/langs/javascript.mjs").then((mod) => mod.default),
  jsx: () => import("shiki/langs/jsx.mjs").then((mod) => mod.default),
  json: () => import("shiki/langs/json.mjs").then((mod) => mod.default),
  jsonc: () => import("shiki/langs/jsonc.mjs").then((mod) => mod.default),
  json5: () => import("shiki/langs/json5.mjs").then((mod) => mod.default),
  markdown: () => import("shiki/langs/markdown.mjs").then((mod) => mod.default),
  python: () => import("shiki/langs/python.mjs").then((mod) => mod.default),
  go: () => import("shiki/langs/go.mjs").then((mod) => mod.default),
  rust: () => import("shiki/langs/rust.mjs").then((mod) => mod.default),
  ruby: () => import("shiki/langs/ruby.mjs").then((mod) => mod.default),
  java: () => import("shiki/langs/java.mjs").then((mod) => mod.default),
  c: () => import("shiki/langs/c.mjs").then((mod) => mod.default),
  cpp: () => import("shiki/langs/cpp.mjs").then((mod) => mod.default),
  csharp: () => import("shiki/langs/csharp.mjs").then((mod) => mod.default),
  php: () => import("shiki/langs/php.mjs").then((mod) => mod.default),
  kotlin: () => import("shiki/langs/kotlin.mjs").then((mod) => mod.default),
  swift: () => import("shiki/langs/swift.mjs").then((mod) => mod.default),
  scala: () => import("shiki/langs/scala.mjs").then((mod) => mod.default),
  dart: () => import("shiki/langs/dart.mjs").then((mod) => mod.default),
  lua: () => import("shiki/langs/lua.mjs").then((mod) => mod.default),
  r: () => import("shiki/langs/r.mjs").then((mod) => mod.default),
  elixir: () => import("shiki/langs/elixir.mjs").then((mod) => mod.default),
  zig: () => import("shiki/langs/zig.mjs").then((mod) => mod.default),
  sql: () => import("shiki/langs/sql.mjs").then((mod) => mod.default),
  shellscript: () => import("shiki/langs/shellscript.mjs").then((mod) => mod.default),
  powershell: () => import("shiki/langs/powershell.mjs").then((mod) => mod.default),
  yaml: () => import("shiki/langs/yaml.mjs").then((mod) => mod.default),
  toml: () => import("shiki/langs/toml.mjs").then((mod) => mod.default),
  ini: () => import("shiki/langs/ini.mjs").then((mod) => mod.default),
  css: () => import("shiki/langs/css.mjs").then((mod) => mod.default),
  scss: () => import("shiki/langs/scss.mjs").then((mod) => mod.default),
  less: () => import("shiki/langs/less.mjs").then((mod) => mod.default),
  sass: () => import("shiki/langs/sass.mjs").then((mod) => mod.default),
  html: () => import("shiki/langs/html.mjs").then((mod) => mod.default),
  vue: () => import("shiki/langs/vue.mjs").then((mod) => mod.default),
  svelte: () => import("shiki/langs/svelte.mjs").then((mod) => mod.default),
  graphql: () => import("shiki/langs/graphql.mjs").then((mod) => mod.default),
  hcl: () => import("shiki/langs/hcl.mjs").then((mod) => mod.default),
  proto: () => import("shiki/langs/proto.mjs").then((mod) => mod.default),
  groovy: () => import("shiki/langs/groovy.mjs").then((mod) => mod.default),
  perl: () => import("shiki/langs/perl.mjs").then((mod) => mod.default),
  haskell: () => import("shiki/langs/haskell.mjs").then((mod) => mod.default),
  clojure: () => import("shiki/langs/clojure.mjs").then((mod) => mod.default),
  erlang: () => import("shiki/langs/erlang.mjs").then((mod) => mod.default),
  julia: () => import("shiki/langs/julia.mjs").then((mod) => mod.default),
  nim: () => import("shiki/langs/nim.mjs").then((mod) => mod.default),
  solidity: () => import("shiki/langs/solidity.mjs").then((mod) => mod.default),
  prisma: () => import("shiki/langs/prisma.mjs").then((mod) => mod.default),
  astro: () => import("shiki/langs/astro.mjs").then((mod) => mod.default),
  makefile: () => import("shiki/langs/makefile.mjs").then((mod) => mod.default),
  dockerfile: () => import("shiki/langs/dockerfile.mjs").then((mod) => mod.default),
};

let highlighter: Promise<HighlighterCore> | null = null;
const loaded = new Set<string>();
const cache = new Map<string, ThemedToken[][]>();

function getHighlighter(): Promise<HighlighterCore> {
  highlighter ??= createHighlighterCore({
    themes: [theme],
    langs: [],
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  });
  return highlighter;
}

async function tokenize(code: string, lang: string | null): Promise<ThemedToken[][]> {
  const instance = await getHighlighter();
  const loader = lang ? LOADERS[lang] : undefined;
  const resolved = loader ? lang : "text";
  try {
    if (loader && resolved && !loaded.has(resolved)) {
      await instance.loadLanguage(await loader());
      loaded.add(resolved);
    }
    return instance.codeToTokens(code, { lang: resolved ?? "text", theme: THEME }).tokens;
  } catch {
    return instance.codeToTokens(code, { lang: "text", theme: THEME }).tokens;
  }
}

export async function highlightFile(key: string, code: string, lang: string | null): Promise<ThemedToken[][]> {
  const cached = cache.get(key);
  if (cached) return cached;
  const tokens = await tokenize(code, lang);
  if (cache.size >= 16) cache.clear();
  cache.set(key, tokens);
  return tokens;
}
