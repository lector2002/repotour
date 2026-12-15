import { AnalysisView } from "@/features/nexus/AnalysisView";

export default async function TourPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  return <AnalysisView owner={decodeURIComponent(owner)} repo={decodeURIComponent(repo)} />;
}
