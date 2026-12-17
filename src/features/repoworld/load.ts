import { latestTourSha, readTour, readTourBundle } from "@/server/analyze/store";
import { buildWorldData, type WorldData } from "./data";

// The mockup covers one repo; other repos get a plain notice until the owner approves the design.
export const MOCKUP_REPO = { owner: "expressjs", repo: "express" };

export async function loadWorld(owner: string, repo: string): Promise<WorldData | null> {
  if (owner !== MOCKUP_REPO.owner || repo !== MOCKUP_REPO.repo) return null;
  const sha = await latestTourSha(owner, repo);
  if (!sha) return null;
  const [spec, bundle] = await Promise.all([readTour(owner, repo, sha), readTourBundle(owner, repo, sha)]);
  if (!spec || !bundle) return null;
  return buildWorldData(spec, bundle.files);
}
