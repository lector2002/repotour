import { generateSimpleScene } from "@/server/simple/scene";

function loadEnv(): void {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    console.error("Could not load .env.local");
  }
}

function parseArgs(): { owner: string; repo: string } {
  const input = process.argv[2] ?? "expressjs/express";
  const [owner, repo] = input.split("/");
  if (!owner || !repo) throw new Error(`Use owner/repo, got "${input}"`);
  return { owner, repo };
}

async function main(): Promise<void> {
  loadEnv();
  const { owner, repo } = parseArgs();
  const record = await generateSimpleScene(owner, repo);
  console.log(
    [`${owner}/${repo}`, record.model, record.provider ?? "Nexus", `${Math.round(record.ms)}`, `${record.scene.stations.length}`, `${record.scene.steps.length}`].join(" | "),
  );
  console.log(JSON.stringify(record.scene, null, 2));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
