import type { LineRange } from "@/contracts";

export const CODE_WINDOW_LINES = 18;

export function windowAround(lines: LineRange, fileLineCount: number): { start: number; end: number } {
  const total = Math.max(fileLineCount, lines[1], 1);
  const span = Math.min(CODE_WINDOW_LINES, total);
  const target = Math.max(lines[0] - 6, 1);
  const start = Math.max(1, Math.min(target, total - span + 1));
  return { start, end: start + span - 1 };
}
