import { githubStatusMessage, withGithubTimeout } from "./net";
import type { HeadRef } from "./types";

export const REFS_TIMEOUT_MS = 20_000;

const HEAD_REF_RE = /^([0-9a-f]{40})\s+HEAD(?:\u0000|\s|$)/;
const SYMREF_RE = /symref=HEAD:refs\/heads\/(\S+)/;

export function parseHeadAdvertisement(body: string): HeadRef | null {
  let offset = 0;
  while (offset + 4 <= body.length) {
    const header = body.slice(offset, offset + 4);
    if (!/^[0-9a-f]{4}$/.test(header)) return null;
    const length = Number.parseInt(header, 16);
    if (length < 4) {
      offset += 4;
      continue;
    }
    const line = body.slice(offset + 4, offset + length);
    offset += length;
    if (line.startsWith("# service=")) continue;
    const match = HEAD_REF_RE.exec(line);
    if (!match) return null;
    const symref = SYMREF_RE.exec(line);
    return { sha: match[1] ?? "", branch: symref?.[1] ?? "HEAD" };
  }
  return null;
}

export class RepoAccessError extends Error {
  constructor(owner: string, repo: string) {
    super("Repo not found or private");
    this.name = "RepoAccessError";
    this.cause = `${owner}/${repo}`;
  }
}

export async function resolveHead(owner: string, repo: string): Promise<HeadRef> {
  const url = `https://github.com/${owner}/${repo}.git/info/refs?service=git-upload-pack`;
  const head = await withGithubTimeout(REFS_TIMEOUT_MS, async (signal) => {
    const response = await fetch(url, {
      headers: { Accept: "application/x-git-upload-pack-advertisement" },
      redirect: "follow",
      signal,
    });
    if (response.status === 401 || response.status === 404) {
      throw new RepoAccessError(owner, repo);
    }
    if (!response.ok) {
      throw new Error(githubStatusMessage(response.status) ?? `GitHub refs request failed (${response.status})`);
    }
    return parseHeadAdvertisement(await response.text());
  });
  if (!head || !head.sha) throw new RepoAccessError(owner, repo);
  return head;
}
