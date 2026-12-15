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
  const initial = readUrlState(await searchParams);
  return <TourView owner={decodeURIComponent(owner)} repo={decodeURIComponent(repo)} initial={initial} />;
}
