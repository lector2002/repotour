import { readFile, stat } from "node:fs/promises";
import { parseSource } from "@/server/analyze/source";
import { readSimpleScene } from "@/server/simple/scene";
import { videoOutputPath } from "@/server/video/paths";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const source = parseSource(url.searchParams.get("owner"), url.searchParams.get("repo"));
  if (!source) {
    return Response.json({ message: "Use a valid owner and repo." }, { status: 400 });
  }
  const owner = url.searchParams.get("owner")!;
  const repo = url.searchParams.get("repo")!;
  const record = await readSimpleScene(owner, repo);
  if (!record) return Response.json({ message: "No video yet for this repository." }, { status: 404 });

  const path = videoOutputPath(owner, repo, record.sha, record.generatedAt);
  let size = 0;
  try {
    const info = await stat(path);
    if (!info.isFile()) throw new Error("not a file");
    size = info.size;
  } catch {
    return Response.json({ message: "No video yet for this repository." }, { status: 404 });
  }

  const headers = new Headers({
    "Content-Type": "video/mp4",
    "Content-Length": String(size),
    "Cache-Control": "no-store",
  });
  if (url.searchParams.get("download") === "1") {
    headers.set("Content-Disposition", `attachment; filename="repotour-${owner}-${repo}-simple.mp4"`);
  }
  // Readable.toWeb throws "Controller is already closed" when the player cancels mid-stream.
  return new Response(new Uint8Array(await readFile(path)), { status: 200, headers });
}
