import { readTour, readTourBundle, latestTourSha } from "@/server/analyze/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const owner = url.searchParams.get("owner");
  const repo = url.searchParams.get("repo");
  if (!owner || !repo) {
    return Response.json({ message: "Use ?owner=<owner>&repo=<repo>." }, { status: 400 });
  }

  const sha = await latestTourSha(owner, repo);
  if (!sha) {
    return Response.json({ message: "No tour yet for this repository." }, { status: 404 });
  }

  const spec = await readTour(owner, repo, sha);
  const bundle = await readTourBundle(owner, repo, sha);
  if (!spec || !bundle) {
    return Response.json({ message: "No tour yet for this repository." }, { status: 404 });
  }

  const needed = new Set<string>();
  for (const step of spec.steps) needed.add(step.file);
  for (const flow of spec.flows) {
    for (const step of flow.steps) needed.add(step.file);
  }

  const code: Record<string, string> = {};
  for (const file of bundle.files) {
    if (needed.has(file.path)) code[file.path] = file.content;
  }

  return Response.json({ spec, code });
}
