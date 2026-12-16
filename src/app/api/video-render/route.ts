import { z } from "zod";
import { parseSource } from "@/server/analyze/source";
import { videoJobs } from "@/server/video/jobs3d";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  owner: z.string().min(1).max(120),
  repo: z.string().min(1).max(120),
  depth: z.enum(["beginner", "developer", "expert"]),
  voice: z.boolean(),
});

function renderOrigin(): string {
  const configured = process.env.RENDER_ORIGIN?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return `http://127.0.0.1:${process.env.PORT ?? 4000}`;
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ message: "Send a JSON body." }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ message: "Send owner, repo, depth and voice." }, { status: 400 });
  }
  const { owner, repo, depth, voice } = parsed.data;
  if (!parseSource(owner, repo)) {
    return Response.json({ message: "Use a valid owner and repo." }, { status: 400 });
  }
  const job = videoJobs.start({ owner, repo, depth, voice, origin: renderOrigin() });
  return Response.json({ jobId: job.jobId });
}

export async function GET(request: Request): Promise<Response> {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return Response.json({ message: "Use ?id=<jobId>." }, { status: 400 });
  const status = videoJobs.get(id);
  if (!status) return Response.json({ message: "No such render job." }, { status: 404 });
  return Response.json(status);
}

export async function DELETE(request: Request): Promise<Response> {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return Response.json({ message: "Use ?id=<jobId>." }, { status: 400 });
  const canceled = videoJobs.cancel(id);
  if (!canceled) return Response.json({ message: "No such render job." }, { status: 404 });
  return Response.json({ canceled: true });
}
