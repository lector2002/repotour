import { settledEvents } from "@/server/analyze/pipeline";
import { latestTourSha, readEvents, readTour, readTourBundle } from "@/server/analyze/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_MODULE_FILE_BYTES = 48 * 1024;
const MAX_INLINE_BYTES = 3 * 1024 * 1024;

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
  let inlineBytes = 0;
  for (const file of bundle.files) {
    if (!needed.has(file.path)) continue;
    code[file.path] = file.content;
    inlineBytes += file.content.length;
  }

  const byPath = new Map(bundle.files.map((file) => [file.path, file]));
  for (const module of spec.modules) {
    for (const path of module.files) {
      if (code[path] !== undefined) continue;
      const file = byPath.get(path);
      if (!file || file.size > MAX_MODULE_FILE_BYTES) continue;
      if (inlineBytes + file.content.length > MAX_INLINE_BYTES) continue;
      code[path] = file.content;
      inlineBytes += file.content.length;
    }
  }

  const events = settledEvents(await readEvents(owner, repo, sha)).map((event) => ({ ...event, recorded: true }));

  return Response.json({ spec, code, events });
}
