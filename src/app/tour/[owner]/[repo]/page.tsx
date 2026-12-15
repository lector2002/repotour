import { TourView } from "@/features/player/TourView";
import { readUrlState, type SearchParams } from "@/features/player/urlState";

export default async function TourPage({
  params,
  searchParams,
}: {
  params: Promise<{ owner: string; repo: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { owner, repo } = await params;
  const search = await searchParams;
  const analyze = (Array.isArray(search.analyze) ? search.analyze[0] : search.analyze) === "1";
  const initial = readUrlState(search);
  return (
    <TourView
      owner={decodeURIComponent(owner)}
      repo={decodeURIComponent(repo)}
      initial={initial}
      forceAnalysis={analyze}
    />
  );
}
