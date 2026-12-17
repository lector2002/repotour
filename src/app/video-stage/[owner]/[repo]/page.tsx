import { StageView } from "@/features/videorepo/StageView";
import { readSimpleScene } from "@/server/simple/scene";

export const dynamic = "force-dynamic";

type Params = Promise<{ owner: string; repo: string }>;

export default async function VideoStagePage({ params }: { params: Params }) {
  const { owner: rawOwner, repo: rawRepo } = await params;
  const owner = decodeURIComponent(rawOwner);
  const repo = decodeURIComponent(rawRepo);
  const record = await readSimpleScene(owner, repo);
  if (!record) {
    return (
      <main>
        <p>The stage could not load: no picture yet</p>
      </main>
    );
  }
  return <StageView record={record} />;
}
