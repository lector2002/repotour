import { join } from "node:path";
import { cacheDir } from "@/server/ingest";

export function videoDir(owner: string, repo: string, sha: string): string {
  return join(cacheDir(owner, repo, sha), "video");
}

export function videoOutputPath(owner: string, repo: string, sha: string, generatedAt: number): string {
  return join(videoDir(owner, repo, sha), `simple-${generatedAt}.mp4`);
}
