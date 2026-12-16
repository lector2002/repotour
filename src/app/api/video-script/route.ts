import { latestTourSha, readTour, readTourBundle } from "@/server/analyze/store";
import { friendlyApiMessage, NexusApiError } from "@/server/nexus/client";
import { fallbackVideoScript, generateVideoScript, readVideoScript, videoScriptRequestSchema, writeVideoScript } from "@/server/video/script";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ message: "Send a JSON body." }, { status: 400 });
  }

  const parsed = videoScriptRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ message: "Send owner and repo." }, { status: 400 });
  }

  const { owner, repo } = parsed.data;
  const sha = await latestTourSha(owner, repo);
  if (!sha) {
    return Response.json({ message: "No tour yet for this repository." }, { status: 404 });
  }

  const cached = await readVideoScript(owner, repo, sha);
  if (cached) {
    return Response.json({ script: cached });
  }

  const spec = await readTour(owner, repo, sha);
  const bundle = await readTourBundle(owner, repo, sha);
  if (!spec || !bundle) {
    return Response.json({ message: "No tour yet for this repository." }, { status: 404 });
  }

  try {
    const script = await generateVideoScript(spec, bundle.files);
    if (script.source === "nexus") {
      await writeVideoScript(owner, repo, sha, script);
    }
    return Response.json({ script });
  } catch (error) {
    if (error instanceof NexusApiError) {
      const script = fallbackVideoScript(spec, bundle.files);
      return Response.json({ script, notice: friendlyApiMessage(error) });
    }
    return Response.json({ message: "The video script could not be generated. Try again." }, { status: 503 });
  }
}
