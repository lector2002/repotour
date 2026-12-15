import type { NexusEvent } from "@/contracts";
import type { Depth } from "./types";

export type AskRef = { file: string; lines: [number, number]; why: string };

export type AskAnswer = { answer: string; refs: AskRef[]; event: NexusEvent | null };

export type AskRequest = {
  owner: string;
  repo: string;
  stepId: string;
  question: string;
  depth: Depth;
};

const MAX_REFS = 4;

function toRange(value: unknown): [number, number] | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const [start, end] = value;
  if (typeof start !== "number" || typeof end !== "number") return null;
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return [Math.round(start), Math.round(end)];
}

export function readAnswer(body: unknown): AskAnswer | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  if (typeof record.answer !== "string" || !record.answer.trim()) return null;
  const refs: AskRef[] = [];
  for (const entry of Array.isArray(record.refs) ? record.refs : []) {
    if (!entry || typeof entry !== "object") continue;
    const ref = entry as Record<string, unknown>;
    const lines = toRange(ref.lines);
    if (typeof ref.file !== "string" || !lines) continue;
    refs.push({ file: ref.file, lines, why: typeof ref.why === "string" ? ref.why : "" });
    if (refs.length >= MAX_REFS) break;
  }
  const event = record.event && typeof record.event === "object" ? (record.event as NexusEvent) : null;
  return { answer: record.answer.trim(), refs, event };
}

export async function askQuestion(input: AskRequest, signal?: AbortSignal): Promise<AskAnswer> {
  const response = await fetch("/api/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal,
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      body && typeof body === "object" && typeof (body as Record<string, unknown>).message === "string"
        ? String((body as Record<string, unknown>).message)
        : "The answer could not be generated. Try again.";
    throw new Error(message);
  }
  const answer = readAnswer(body);
  if (!answer) throw new Error("The answer came back in an unexpected shape.");
  return answer;
}
