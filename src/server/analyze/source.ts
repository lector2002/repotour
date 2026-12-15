import type { AnalysisSource } from "./pipeline";

const SEGMENT = /^[A-Za-z0-9._-]+$/;

export function parseSource(owner: string | null, repo: string | null): AnalysisSource | null {
  if (!owner || !repo) return null;
  if (!SEGMENT.test(owner) || !SEGMENT.test(repo)) return null;
  if (owner === "." || owner === ".." || repo === "." || repo === "..") return null;
  if (owner === "local") {
    return repo === "self" ? { kind: "local", name: "self" } : null;
  }
  return { kind: "github", owner, repo };
}
