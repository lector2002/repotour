import type { SourceFile } from "@/contracts";
import { countLines } from "@/server/ingest/text";

export type AskRef = { file: string; lines: [number, number]; why: string };

export type RawRef = { file: string; lines: [number, number]; why: string };

export const MAX_REF_FILES = 4;
export const MAX_REF_SPAN = 40;
const FALLBACK_WHY = "part of this step";
const MAX_WHY_CHARS = 160;

function totalLines(file: SourceFile): number {
  return Math.max(1, file.lines || countLines(file.content));
}

export function clampRange(total: number, requested: [number, number]): [number, number] {
  const rawStart = Number.isFinite(requested[0]) ? Math.round(requested[0]) : 1;
  const start = Math.min(Math.max(1, rawStart), total);
  const rawEnd = Number.isFinite(requested[1]) ? Math.round(requested[1]) : start;
  const end = Math.min(Math.max(start, rawEnd), total, start + MAX_REF_SPAN - 1);
  return [start, end];
}

export function repairRefs(raw: RawRef[], files: Map<string, SourceFile>): AskRef[] {
  const out: AskRef[] = [];
  const seen = new Set<string>();
  for (const candidate of raw) {
    const file = files.get(candidate.file);
    if (!file || seen.has(candidate.file)) continue;
    seen.add(candidate.file);
    const why = (candidate.why ?? "").trim() || FALLBACK_WHY;
    out.push({
      file: file.path,
      lines: clampRange(totalLines(file), candidate.lines),
      why: why.slice(0, MAX_WHY_CHARS),
    });
    if (out.length >= MAX_REF_FILES) break;
  }
  return out;
}
