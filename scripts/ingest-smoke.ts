import { parseRepoInput } from "@/lib/repoRef";
import { ingestRepo } from "@/server/ingest/ingest";

async function main(): Promise<void> {
  const input = process.argv[2];
  if (!input) {
    console.error("Usage: npx tsx scripts/ingest-smoke.ts <owner>/<repo>");
    process.exitCode = 1;
    return;
  }
  const parsed = parseRepoInput(input);
  if (!parsed) {
    console.error(`Could not parse repo "${input}". Use owner/repo.`);
    process.exitCode = 1;
    return;
  }

  const started = performance.now();
  const result = await ingestRepo(parsed.owner, parsed.repo);
  const elapsed = performance.now() - started;

  const top = result.files.slice(0, 15);
  console.log(`${parsed.owner}/${parsed.repo}@${result.meta.sha.slice(0, 7)} (${result.meta.branch})`);
  console.log(`files: ${result.files.length} of ${result.meta.totalFiles} candidates`);
  console.log(`import edges: ${result.edges.length}`);
  console.log(`cache: ${result.cached ? "hit" : "miss"}`);
  console.log(`time: ${Math.round(elapsed)} ms`);
  console.log("top 15 by score:");
  for (const file of top) {
    console.log(`  ${String(Math.round(file.score)).padStart(5)}  ${file.path}`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
