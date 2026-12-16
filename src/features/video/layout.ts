export const FRAME_WIDTH = 1920;
export const FRAME_HEIGHT = 1080;

export type Slot = {
  key: string;
  startMs: number;
  durationMs: number;
  spoken: boolean;
};

export function summaryNarration(file: string | undefined): string {
  const name = file ? file.split("/").pop() ?? file : "";
  return name ? `Start reading here: ${name} first.` : "Start reading here.";
}

export function orderParts<T extends { moduleId: string }>(
  parts: T[],
  flow: { stops: { moduleId: string }[] } | null,
): T[] {
  const ordered: T[] = [];
  const used = new Set<string>();
  for (const stop of flow?.stops ?? []) {
    const part = parts.find((entry) => entry.moduleId === stop.moduleId && !used.has(entry.moduleId));
    if (!part) continue;
    ordered.push(part);
    used.add(part.moduleId);
  }
  for (const part of parts) {
    if (used.has(part.moduleId)) continue;
    ordered.push(part);
    used.add(part.moduleId);
  }
  return ordered;
}
