import type { Metadata } from "next";
import { WorldPage } from "../WorldPage";

export const dynamic = "force-dynamic";

type Params = Promise<{ owner: string; repo: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { owner, repo } = await params;
  return { title: `${decodeURIComponent(owner)}/${decodeURIComponent(repo)} middleware lab · RepoTour` };
}

export default function Page({ params }: { params: Params }) {
  return <WorldPage params={params} mode="lab" />;
}
