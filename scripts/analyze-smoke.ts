import { startAnalysis, type AnalysisSource } from "@/server/analyze";
import type { NexusEvent } from "@/contracts";

type ModelTotal = { calls: number; promptTokens: number; completionTokens: number; ms: number };

function loadEnv(): void {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    console.error("Could not load .env.local");
  }
}

function parseArgs(): AnalysisSource {
  const input = process.argv[2] ?? "expressjs/express";
  if (input === "local/self") return { kind: "local", name: "self" };
  const [owner, repo] = input.split("/");
  if (!owner || !repo) throw new Error(`Use owner/repo, got "${input}"`);
  return { kind: "github", owner, repo };
}

function printDone(event: NexusEvent): void {
  const tokens = (event.promptTokens ?? 0) + (event.completionTokens ?? 0);
  const parts = [event.stage, event.model ?? "-", `${tokens}t`, `${Math.round(event.ms ?? 0)}ms`, event.label];
  console.log(parts.join(" | "));
}

function main(): Promise<void> {
  loadEnv();
  const source = parseArgs();
  const started = Date.now();
  const totals = new Map<string, ModelTotal>();

  return new Promise((resolve, reject) => {
    const job = startAnalysis(source);
    const stop = job.subscribe((message) => {
      if (message.type === "nexus") {
        const event = message.event;
        if (event.status === "done" && event.stage !== "ingest") printDone(event);
        if (event.status === "done" && event.model) {
          const current = totals.get(event.model) ?? { calls: 0, promptTokens: 0, completionTokens: 0, ms: 0 };
          totals.set(event.model, {
            calls: current.calls + 1,
            promptTokens: current.promptTokens + (event.promptTokens ?? 0),
            completionTokens: current.completionTokens + (event.completionTokens ?? 0),
            ms: current.ms + (event.ms ?? 0),
          });
        }
        return;
      }
      if (message.type === "done") {
        stop();
        const wall = Date.now() - started;
        console.log("");
        console.log(`sha: ${message.sha.slice(0, 7)}`);
        console.log(`wall: ${(wall / 1000).toFixed(1)} s`);
        console.log("totals per model:");
        for (const [model, total] of [...totals.entries()].sort((a, b) => b[1].calls - a[1].calls)) {
          console.log(
            `  ${model} | ${total.calls} calls | in ${total.promptTokens} | out ${total.completionTokens} | ${(total.ms / 1000).toFixed(1)} s`,
          );
        }
        resolve();
        return;
      }
      if (message.type === "error") {
        stop();
        reject(new Error(message.message));
      }
    });
  });
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
