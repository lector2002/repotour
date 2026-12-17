import type { Metadata } from "next";
import Link from "next/link";
import { readTour, readTourBundle } from "@/server/analyze/store";
import { readSimpleScene } from "@/server/simple/scene";
import { SimpleWorld } from "@/features/simpleworld/SimpleWorld";

export const dynamic = "force-dynamic";

type Params = Promise<{ owner: string; repo: string }>;

const MAX_SNIPPET_LINES = 12;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { owner, repo } = await params;
  return { title: `${decodeURIComponent(owner)}/${decodeURIComponent(repo)} in one picture · RepoTour` };
}

export default async function SimplePage({ params }: { params: Params }) {
  const { owner: rawOwner, repo: rawRepo } = await params;
  const owner = decodeURIComponent(rawOwner);
  const repo = decodeURIComponent(rawRepo);
  const record = await readSimpleScene(owner, repo);
  if (!record) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-6">
        <h1 className="font-display text-[28px] text-text">No simple picture yet for this repo.</h1>
        <Link href={`/tour/${owner}/${repo}`} className="text-accent hover:underline">
          Go to the tour
        </Link>
      </main>
    );
  }

  const [bundle, tour] = await Promise.all([readTourBundle(owner, repo, record.sha), readTour(owner, repo, record.sha)]);
  const fileByPath = new Map((bundle?.files ?? []).map((file) => [file.path, file]));
  const snippets: Record<string, { file: string; start: number; lines: string[]; from: string }> = {};
  record.scene.steps.forEach((step, index) => {
    if (!step.lines || !step.file) return;
    const match = tour?.steps.find(
      (entry) => entry.file === step.file && entry.lines[0] === step.lines![0] && entry.lines[1] === step.lines![1],
    );
    if (!match) return;
    const file = fileByPath.get(step.file);
    if (!file) return;
    const start = step.lines[0];
    const lines = file.content.split(/\r?\n/).slice(start - 1, start - 1 + MAX_SNIPPET_LINES);
    if (lines.length === 0) return;
    snippets[String(index)] = { file: step.file, start, lines, from: match.title };
  });

  const labLink = owner === "expressjs" && repo === "express" ? "/world/expressjs/express/lab" : undefined;

  return <SimpleWorld record={record} snippets={snippets} labLink={labLink} />;
}
