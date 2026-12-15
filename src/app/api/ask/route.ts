import { answerQuestion, askRequestSchema } from "@/server/ask";
import { latestTourSha, readTour, readTourBundle } from "@/server/analyze/store";
import { friendlyApiMessage, NexusApiError } from "@/server/nexus/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function calmMessage(error: NexusApiError): { status: number; message: string } {
  if (error.status === 429 || error.code === "usage_limit_reached") {
    return { status: 429, message: friendlyApiMessage(error) };
  }
  return { status: 503, message: friendlyApiMessage(error) };
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ message: "Send a JSON body." }, { status: 400 });
  }

  const parsed = askRequestSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const message =
      issue?.path[0] === "question"
        ? "Ask a question between 3 and 500 characters."
        : "Send owner, repo, stepId, question and depth.";
    return Response.json({ message }, { status: 400 });
  }

  const { owner, repo, stepId, question, depth } = parsed.data;
  const sha = await latestTourSha(owner, repo);
  if (!sha) {
    return Response.json({ message: "No tour yet for this repository." }, { status: 404 });
  }

  const spec = await readTour(owner, repo, sha);
  const bundle = await readTourBundle(owner, repo, sha);
  if (!spec || !bundle) {
    return Response.json({ message: "No tour yet for this repository." }, { status: 404 });
  }

  try {
    const result = await answerQuestion({ spec, files: bundle.files, stepId, question, depth });
    if (!result) {
      return Response.json({ message: "That step is not part of this tour." }, { status: 404 });
    }
    return Response.json({ answer: result.answer, refs: result.refs, event: result.event });
  } catch (error) {
    if (error instanceof NexusApiError) {
      const calm = calmMessage(error);
      return Response.json({ message: calm.message }, { status: calm.status });
    }
    return Response.json({ message: "The answer could not be generated. Try again." }, { status: 503 });
  }
}
