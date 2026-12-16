import { join } from "node:path";
import { cacheDir } from "@/server/ingest";

const STAGE_STYLE = "flat";

export function videoDir(owner: string, repo: string, sha: string): string {
  return join(cacheDir(owner, repo, sha), "video");
}

export function videoOutputPath(
  owner: string,
  repo: string,
  sha: string,
  depth: string,
  voice: boolean,
  version: number,
): string {
  return join(videoDir(owner, repo, sha), `${depth}-${voice ? "voice" : "novoice"}-v${version}-${STAGE_STYLE}.mp4`);
}
