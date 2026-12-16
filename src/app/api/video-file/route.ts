import { readFile, stat } from "node:fs/promises";
import { latestTourSha } from "@/server/analyze/store";
import { parseSource } from "@/server/analyze/source";
import { VIDEO_SCRIPT_VERSION } from "@/server/video/script";
import { subtitlePath, videoOutputPath } from "@/server/video/paths";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isDepth(value: string | null): value is "beginner" | "developer" | "expert" {
  return value === "beginner" || value === "developer" || value === "expert";
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const source = parseSource(url.searchParams.get("owner"), url.searchParams.get("repo"));
  if (!source) {
    return Response.json({ message: "Use a valid owner and repo." }, { status: 400 });
  }
  const owner = url.searchParams.get("owner")!;
  const repo = url.searchParams.get("repo")!;
  const depth = url.searchParams.get("depth");
  if (!isDepth(depth)) {
    return Response.json({ message: "Use ?depth=beginner, developer or expert." }, { status: 400 });
  }
  const voice = url.searchParams.get("voice") === "1";
  const sha = await latestTourSha(owner, repo);
  if (!sha) return Response.json({ message: "No video yet for this repository." }, { status: 404 });

  const video = videoOutputPath(owner, repo, sha, depth, voice, VIDEO_SCRIPT_VERSION);
  const subtitles = url.searchParams.get("kind") === "vtt";
  const path = subtitles ? subtitlePath(video) : video;
  let size = 0;
  try {
    const info = await stat(path);
    if (!info.isFile()) throw new Error("not a file");
    size = info.size;
  } catch {
    return Response.json({ message: "No video yet for this repository." }, { status: 404 });
  }

  const headers = new Headers({
    "Content-Type": subtitles ? "text/vtt; charset=utf-8" : "video/mp4",
    "Content-Length": String(size),
    "Cache-Control": "no-store",
  });
  if (!subtitles && url.searchParams.get("download") === "1") {
    headers.set("Content-Disposition", `attachment; filename="repotour-${owner}-${repo}-${depth}.mp4"`);
  }
  // Readable.toWeb throws "Controller is already closed" when the player cancels mid-stream.
  return new Response(new Uint8Array(await readFile(path)), { status: 200, headers });
}
