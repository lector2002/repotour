import { StageView } from "@/features/videoflat/StageView";

export default async function VideoStagePage({
  params,
  searchParams,
}: {
  params: Promise<{ owner: string; repo: string }>;
  searchParams: Promise<{ depth?: string | string[]; voice?: string | string[] }>;
}) {
  const { owner, repo } = await params;
  const search = await searchParams;
  const depthParam = Array.isArray(search.depth) ? search.depth[0] : search.depth;
  const depth = depthParam === "developer" || depthParam === "expert" ? depthParam : "beginner";
  const voiceParam = Array.isArray(search.voice) ? search.voice[0] : search.voice;
  const voice = voiceParam !== "0";
  return <StageView owner={decodeURIComponent(owner)} repo={decodeURIComponent(repo)} depth={depth} voice={voice} />;
}
