import type { VideoScript } from "@/contracts";
import { latestTourSha, readTour, readTourBundle } from "@/server/analyze/store";
import { friendlyApiMessage, NexusApiError } from "@/server/nexus/client";
import { fallbackVideoScript, generateVideoScript, readVideoScript, writeVideoScript } from "./script";

export type ScriptResult = {
  sha: string;
  script: VideoScript;
  notice: string | null;
};

export async function ensureVideoScript(owner: string, repo: string): Promise<ScriptResult> {
  const sha = await latestTourSha(owner, repo);
  if (!sha) throw new Error("No tour yet for this repository.");

  const cached = await readVideoScript(owner, repo, sha);
  if (cached) return { sha, script: cached, notice: null };

  const spec = await readTour(owner, repo, sha);
  const bundle = await readTourBundle(owner, repo, sha);
  if (!spec || !bundle) throw new Error("No tour yet for this repository.");

  try {
    const script = await generateVideoScript(spec, bundle.files);
    if (script.source === "nexus") await writeVideoScript(owner, repo, sha, script);
    return { sha, script, notice: null };
  } catch (error) {
    if (error instanceof NexusApiError) {
      return { sha, script: fallbackVideoScript(spec, bundle.files), notice: friendlyApiMessage(error) };
    }
    throw new Error("The video script could not be generated. Try again.");
  }
}
