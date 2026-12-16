import { randomUUID } from "node:crypto";
import { z } from "zod";
import { fileRoleSchema, type FileSummary, type FileSymbol, type NexusEvent, type SourceFile } from "@/contracts";
import { extractSymbols, type SymbolDef } from "@/server/ingest";
import { extensionOf } from "@/server/ingest/paths";
import { callJson, NexusApiError } from "@/server/nexus/client";
import { mapLimit } from "@/server/nexus/pool";
import { readSummary, summaryHash, writeSummary, type SummaryCall } from "./summaryCache";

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

export type SummarizeResult = {
  summaries: FileSummary[];
  fallbackCount: number;
};

export function isFixturePath(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  const segments = lower.split("/").slice(0, -1);
  return segments.some((segment) => segment === "fixtures" || segment === "__fixtures__" || segment === "testdata");
}

export function isStaticAssetPath(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  const ext = extensionOf(lower);
  if (!["txt", "css", "html", "svg"].includes(ext)) return false;
  const segments = lower.split("/").slice(0, -1);
  return segments.some((segment) => segment === "public" || segment === "static");
}

export function noiseSummary(filePath: string): FileSummary | null {
  if (isFixturePath(filePath)) return { path: filePath, role: "test", summary: "Fixture file.", symbols: [] };
  if (isStaticAssetPath(filePath)) return { path: filePath, role: "other", summary: "Static asset.", symbols: [] };
  return null;
}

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

function lastDoneCall(events: NexusEvent[]): NexusEvent | null {
  let last: NexusEvent | null = null;
  for (const event of events) {
    if (event.status === "done") last = event;
  }
  return last;
}

function cachedFileEvent(filePath: string, call: SummaryCall): NexusEvent {
  return {
    id: randomUUID(),
    stage: "file",
    label: filePath,
    status: "done",
    model: call.model,
    ...(call.provider ? { provider: call.provider } : {}),
    promptTokens: call.promptTokens,
    completionTokens: call.completionTokens,
    ms: call.ms,
    startedAt: Date.now(),
    recorded: false,
    cached: true,
  };
}

async function summarizeFile(file: SourceFile, onEvent?: (event: NexusEvent) => void): Promise<FileSummary> {
  const noise = noiseSummary(file.path);
  if (noise) return noise;

  const hash = summaryHash(file.path, file.content);
  const cached = await readSummary(hash);
  if (cached) {
    onEvent?.(cachedFileEvent(file.path, cached.call));
    return cached.summary;
  }

  const defined = extractSymbols(file.content, file.path);
  const seen: NexusEvent[] = [];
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
      onEvent: (event) => {
        seen.push(event);
        onEvent?.(event);
      },
    });
    const summary: FileSummary = {
      path: file.path,
      role: reply.role,
      summary: clampSummary(reply.summary),
      symbols: matchSymbols(defined, reply.symbols),
    };
    const done = lastDoneCall(seen);
    if (done?.model) {
      await writeSummary(hash, {
        summary,
        call: {
          model: done.model,
          ...(done.provider ? { provider: done.provider } : {}),
          promptTokens: done.promptTokens ?? 0,
          completionTokens: done.completionTokens ?? 0,
          ms: done.ms ?? 0,
        },
      });
    }
    return summary;
  } catch (error) {
    if (error instanceof NexusApiError) throw error;
    return { path: file.path, role: "other", summary: "", symbols: [] };
  }
}

export async function summarizeFiles({ files, onEvent, onProgress }: SummarizeOptions): Promise<SummarizeResult> {
  const targets = files.slice(0, MAX_FILES);
  let done = 0;
  let fallbackCount = 0;
  const signal = { stopped: false };

  const summaries = await mapLimit(
    targets,
    CONCURRENCY,
    async (file) => {
      const summary = await summarizeFile(file, onEvent);
      done += 1;
      onProgress?.(done, targets.length, file.path);
      return summary;
    },
    signal,
  );

  for (const summary of summaries) {
    if (summary.summary === "") fallbackCount += 1;
  }

  return { summaries, fallbackCount };
}
