import Link from "next/link";
import { RepoWorld } from "@/features/repoworld/RepoWorld";
import { loadWorld, MOCKUP_REPO } from "@/features/repoworld/load";

export async function WorldPage({ params, mode }: { params: Promise<{ owner: string; repo: string }>; mode: "world" | "lab" }) {
  const { owner, repo } = await params;
  const data = await loadWorld(decodeURIComponent(owner), decodeURIComponent(repo));
  if (!data) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-6">
        <h1 className="font-display text-[28px] text-text">The virtual repo is a mockup for Express only</h1>
        <p className="text-muted">It needs the owner's approval before it is built for every repo.</p>
        <Link href={`/world/${MOCKUP_REPO.owner}/${MOCKUP_REPO.repo}`} className="text-accent hover:underline">
          Open the Express virtual repo
        </Link>
      </main>
    );
  }
  return <RepoWorld data={data} mode={mode} />;
}
