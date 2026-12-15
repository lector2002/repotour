import { entries } from "tar";
import { MAX_FILE_BYTES, capMarkdown, skipReason } from "./filters";
import { githubStatusMessage, withGithubTimeout } from "./net";
import { normalizePath } from "./paths";
import type { ProgressFn, SourceCandidate } from "./types";

export const MAX_TOTAL_BYTES = 60 * 1024 * 1024;
export const TARBALL_TIMEOUT_MS = 90_000;

const decoder = new TextDecoder("utf-8", { fatal: false });

function stripTopFolder(filePath: string): string {
  const normalized = normalizePath(filePath);
  const slash = normalized.indexOf("/");
  return slash === -1 ? "" : normalized.slice(slash + 1);
}

function readFileBytes(entry: { size: number; bytes: () => Promise<Uint8Array> }): Promise<Uint8Array | null> {
  if (entry.size > MAX_FILE_BYTES) return Promise.resolve(null);
  return entry.bytes();
}

export async function downloadTarball(
  owner: string,
  repo: string,
  sha: string,
  onProgress?: ProgressFn,
): Promise<SourceCandidate[]> {
  const url = `https://codeload.github.com/${owner}/${repo}/tar.gz/${sha}`;
  onProgress?.(`Downloading ${owner}/${repo}@${sha.slice(0, 7)}`);
  const files = await withGithubTimeout(TARBALL_TIMEOUT_MS, async (signal) => {
    const response = await fetch(url, { redirect: "follow", signal });
    if (response.status === 404) throw new Error("Repo not found or private");
    if (!response.ok || !response.body) {
      throw new Error(githubStatusMessage(response.status) ?? `Tarball download failed (${response.status})`);
    }

    const collected: SourceCandidate[] = [];
    let total = 0;

    for await (const entry of entries(response.body)) {
      total += entry.size;
      if (total > MAX_TOTAL_BYTES) {
        throw new Error("Repository archive is larger than 60 MB");
      }
      if (entry.type !== "File") continue;
      const filePath = stripTopFolder(entry.path);
      if (!filePath) continue;
      const bytes = await readFileBytes(entry);
      if (!bytes) continue;
      const content = decoder.decode(bytes);
      if (skipReason(filePath, content, bytes)) continue;
      collected.push({ path: filePath, content, size: bytes.length });
    }
    return collected;
  });

  onProgress?.(`Extracted ${files.length} source files`);
  return capMarkdown(files);
}
