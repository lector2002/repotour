import { basename, extensionOf } from "./paths";

const TEST_DIRS = new Set([
  "test",
  "tests",
  "__tests__",
  "spec",
  "specs",
  "e2e",
  "examples",
  "example",
  "samples",
  "fixtures",
  "benchmarks",
  "bench",
]);

const DOC_DIRS = new Set(["docs", "doc", "documentation", "docs_src", "docs-src", "doc_src", "docs_source"]);

export const MAIN_SOURCE_DIRS = new Set(["lib", "src", "app", "pkg", "internal", "cmd", "core", "source", "sources"]);

const CI_FILES = new Set([
  ".travis.yml",
  ".gitlab-ci.yml",
  ".drone.yml",
  "azure-pipelines.yml",
  "appveyor.yml",
  "jenkinsfile",
  ".gitattributes",
  ".editorconfig",
]);

const CONFIG_NAMES = new Set([
  "tsconfig.json",
  "jsconfig.json",
  "package.json",
  "package-lock.json",
  "composer.json",
  "vercel.json",
  "netlify.toml",
  "cargo.toml",
  "go.mod",
  "go.work",
  "requirements.txt",
  "setup.cfg",
  "tox.ini",
  "pytest.ini",
  "mypy.ini",
  "ruff.toml",
  "dockerfile",
  "docker-compose.yml",
  "docker-compose.yaml",
  "makefile",
  "gnumakefile",
  "justfile",
  "procfile",
  "rakefile",
  "gemfile",
  "pipfile",
  "cmakelists.txt",
  "manifest.in",
]);

const CODE_EXTENSIONS = new Set([
  "ts",
  "tsx",
  "js",
  "jsx",
  "mjs",
  "cjs",
  "py",
  "go",
  "rs",
  "java",
  "rb",
  "php",
  "c",
  "h",
  "cpp",
  "cs",
  "kt",
  "swift",
  "scala",
]);

export const TEST_PENALTY = -80;
export const DOC_PENALTY = -30;
export const CI_PENALTY = -120;

export function isCodePath(filePath: string): boolean {
  return CODE_EXTENSIONS.has(extensionOf(filePath));
}

export function isConfigPath(filePath: string): boolean {
  const name = basename(filePath).toLowerCase();
  if (CONFIG_NAMES.has(name)) return true;
  if (/\.(config|conf|rc)\.[a-z]+$/.test(name)) return true;
  if (/^(webpack|vite|rollup|babel|jest|vitest|eslint|prettier|postcss|tailwind|next|tsup|esbuild)\./.test(name)) {
    return true;
  }
  if (/^(setup|conftest)\.(py|cfg)$/.test(name)) return true;
  return /^(pyproject|tsconfig|jsconfig)\.[a-z]+$/.test(name);
}

export function isCiOrHiddenPath(filePath: string): boolean {
  const segments = filePath.toLowerCase().split("/");
  const name = segments[segments.length - 1] ?? "";
  if (name.startsWith(".")) return true;
  if (CI_FILES.has(name)) return true;
  return segments.slice(0, -1).some((segment) => segment.startsWith("."));
}

export function isTestPath(filePath: string): boolean {
  const name = basename(filePath).toLowerCase();
  if (/\.(test|spec)\.[a-z]+$/.test(name)) return true;
  if (/^test_.+\.py$/.test(name) || /^conftest\.py$/.test(name)) return true;
  if (/_test\.go$/.test(name) || /_test\.rb$/.test(name)) return true;
  const segments = filePath.toLowerCase().split("/").slice(0, -1);
  return segments.some((segment) => TEST_DIRS.has(segment));
}

export function isDocPath(filePath: string): boolean {
  const segments = filePath.toLowerCase().split("/").slice(0, -1);
  return segments.some((segment) => DOC_DIRS.has(segment));
}

export function directoryPenalty(filePath: string): number {
  if (isTestPath(filePath)) return TEST_PENALTY;
  if (isDocPath(filePath)) return DOC_PENALTY;
  if (isCiOrHiddenPath(filePath)) return CI_PENALTY;
  return 0;
}

export function isSupportPath(filePath: string): boolean {
  return directoryPenalty(filePath) < 0;
}

export function isSourcePath(filePath: string): boolean {
  return isCodePath(filePath) && !isConfigPath(filePath) && !isSupportPath(filePath);
}
