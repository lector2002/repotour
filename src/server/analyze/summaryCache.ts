import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileSummarySchema, type FileSummary } from "@/contracts";
import { CACHE_ROOT } from "@/server/ingest";

const SUMMARY_DIR = join(CACHE_ROOT, "summaries");

export function summaryHash(filePath: string, content: string): string {
  return createHash("sha256").update(filePath).update("\u0000").update(content).digest("hex");
}

export async function readSummary(hash: string): Promise<FileSummary | null> {
  try {
    const raw = await readFile(join(SUMMARY_DIR, `${hash}.json`), "utf8");
    const parsed = fileSummarySchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function writeSummary(hash: string, summary: FileSummary): Promise<void> {
  await mkdir(SUMMARY_DIR, { recursive: true });
  await writeFile(join(SUMMARY_DIR, `${hash}.json`), JSON.stringify(summary), "utf8");
}
