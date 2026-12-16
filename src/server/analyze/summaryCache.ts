import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { fileSummarySchema, type FileSummary } from "@/contracts";
import { CACHE_ROOT } from "@/server/ingest";

const SUMMARY_DIR = join(CACHE_ROOT, "summaries");

const summaryCallSchema = z.object({
  model: z.string(),
  provider: z.string().optional(),
  promptTokens: z.number().int().nonnegative(),
  completionTokens: z.number().int().nonnegative(),
  ms: z.number().nonnegative(),
});

export const summaryEntrySchema = z.object({
  summary: fileSummarySchema,
  call: summaryCallSchema,
});

export type SummaryCall = z.infer<typeof summaryCallSchema>;
export type SummaryEntry = z.infer<typeof summaryEntrySchema>;

export function summaryHash(filePath: string, content: string): string {
  return createHash("sha256").update(filePath).update("\u0000").update(content).digest("hex");
}

export async function readSummary(hash: string): Promise<SummaryEntry | null> {
  try {
    const raw = await readFile(join(SUMMARY_DIR, `${hash}.json`), "utf8");
    const parsed = summaryEntrySchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function writeSummary(hash: string, entry: SummaryEntry): Promise<void> {
  await mkdir(SUMMARY_DIR, { recursive: true });
  await writeFile(join(SUMMARY_DIR, `${hash}.json`), JSON.stringify(entry), "utf8");
}
