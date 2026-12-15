import { z } from "zod";
import { fileRoleSchema, type FileSummary, type FileSymbol, type NexusEvent, type SourceFile } from "@/contracts";
import { extractSymbols, type SymbolDef } from "@/server/ingest";
import { callJson } from "@/server/nexus/client";
import { mapLimit } from "@/server/nexus/pool";
import { readSummary, summaryHash, writeSummary } from "./summaryCache";

const CONCURRENCY = 16;
const MAX_FILES = 400;
const MAX_CONTENT_CHARS = 6000;
const MAX_SUMMARY_CHARS = 200;
const MAX_SYMBOLS = 5;

const SYSTEM = [
  "You label one source file from a repository that is being turned into a guided tour.",
  "Answer with JSON only: a role, one plain sentence, and the most important symbol names.",
  "Never invent symbol names that are not in the provided list.",
].join(" ");

const replySchema = z.object({
  role: fileRoleSchema,
  summary: z.string(),
  symbols: z.array(z.string()),
});

export type SummarizeOptions = {
  files: SourceFile[];
  onEvent?: (event: NexusEvent) => void;
  onProgress?: (done: number, total: number, filePath: string) => void;
};

export function matchSymbols(defined: SymbolDef[], names: string[]): FileSymbol[] {
  const byName = new Map<string, SymbolDef>();
  for (const symbol of defined) {
    if (!byName.has(symbol.name)) byName.set(symbol.name, symbol);
  }

  const picked: FileSymbol[] = [];
  const seen = new Set<string>();
  for (const name of names) {
    if (seen.has(name)) continue;
    const match = byName.get(name);
    if (!match) continue;
    seen.add(name);
    picked.push({ name: match.name, kind: match.kind, line: match.line });
    if (picked.length >= MAX_SYMBOLS) break;
  }
  return picked;
}

export function clampSummary(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= MAX_SUMMARY_CHARS) return flat;
  const cut = flat.slice(0, MAX_SUMMARY_CHARS - 1);
  const space = cut.lastIndexOf(" ");
  const body = space > 120 ? cut.slice(0, space) : cut;
  return `${body.trimEnd()}…`;
}

function symbolLines(defined: SymbolDef[]): string {
  if (defined.length === 0) return "(none detected)";
  return defined.map((symbol) => `- ${symbol.name} (${symbol.kind}, line ${symbol.line})`).join("\n");
}

function buildPrompt(file: SourceFile, defined: SymbolDef[]): string {
  const excerpt = file.content.slice(0, MAX_CONTENT_CHARS);
  return [
    `Path: ${file.path}`,
    `Language: ${file.lang}`,
    "",
    "Computed top-level symbols:",
    symbolLines(defined),
    "",
    "Role choices: entry, core, route, model, util, config, test, docs, build, other.",
    "",
    `Source (first ${MAX_CONTENT_CHARS} characters):`,
    "```",
    excerpt,
    "```",
    "",
    "Rules:",
    "- role: the single best fit for what this file is.",
    "- summary: one plain sentence, at most 200 characters, about what this file does for the app.",
    "- symbols: 1 to 5 exact names from the computed list above, most important first. Return [] only when that list is empty.",
  ].join("\n");
}

async function summarizeFile(file: SourceFile, onEvent?: (event: NexusEvent) => void): Promise<FileSummary> {
  const hash = summaryHash(file.path, file.content);
  const cached = await readSummary(hash);
  if (cached) return cached;

  const defined = extractSymbols(file.content, file.path);
  try {
    const reply = await callJson({
      stage: "file",
      label: file.path,
      system: SYSTEM,
      user: buildPrompt(file, defined),
      schema: replySchema,
      schemaName: "file_summary",
      reasoningEffort: "low",
      maxTokens: 4000,
      onEvent,
    });
    const summary: FileSummary = {
      path: file.path,
      role: reply.role,
      summary: clampSummary(reply.summary),
      symbols: matchSymbols(defined, reply.symbols),
    };
    await writeSummary(hash, summary);
    return summary;
  } catch {
    return { path: file.path, role: "other", summary: "", symbols: [] };
  }
}

export async function summarizeFiles({ files, onEvent, onProgress }: SummarizeOptions): Promise<FileSummary[]> {
  const targets = files.slice(0, MAX_FILES);
  let done = 0;

  return mapLimit(targets, CONCURRENCY, async (file) => {
    const summary = await summarizeFile(file, onEvent);
    done += 1;
    onProgress?.(done, targets.length, file.path);
    return summary;
  });
}
