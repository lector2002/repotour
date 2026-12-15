import { isCiOrHiddenPath, isConfigPath, isDocPath, isTestPath } from "@/server/ingest/classify";
import { extensionOf } from "@/server/ingest/paths";
import { isFixturePath } from "./fileSummaries";

const SUPPORT_DIRS = new Set(["example", "examples", "sample", "samples", "demo", "demos", "benchmark", "benchmarks", "bench", "fixtures", "__fixtures__", "testdata"]);

function isExampleFile(filePath: string): boolean {
  const segments = filePath.toLowerCase().split("/").slice(0, -1);
  return segments.some((segment) => SUPPORT_DIRS.has(segment) && segment !== "fixtures" && segment !== "__fixtures__" && segment !== "testdata");
}

export function isSupportFile(filePath: string): boolean {
  if (isTestPath(filePath) || isDocPath(filePath) || isConfigPath(filePath) || isCiOrHiddenPath(filePath)) return true;
  const ext = extensionOf(filePath);
  return ["md", "mdx", "rst"].includes(ext);
}

export function isTestLike(filePath: string): boolean {
  return !isExampleFile(filePath) && (isTestPath(filePath) || isFixturePath(filePath));
}
