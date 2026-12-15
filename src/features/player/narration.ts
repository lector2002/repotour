export const ADVANCE_GAP_MS = 700;

const BEAT_FLOOR_MS = 4000;
const BEAT_CEILING_MS = 11000;

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function estimateNarrationMs(text: string): number {
  return Math.max(4500, countWords(text) * 380);
}

export function beatMs(text: string): number {
  return Math.min(BEAT_CEILING_MS, Math.max(BEAT_FLOOR_MS, 1800 + countWords(text) * 170));
}

export function fallbackNarrationMs(text: string): number {
  return estimateNarrationMs(text) * 2;
}

export function splitSentences(text: string): string[] {
  const parts = text.match(/[^.!?]+[.!?]*/g) ?? [];
  return parts.map((part) => part.trim()).filter(Boolean);
}

export function sentenceShares(sentences: string[]): number[] {
  const counts = sentences.map(countWords);
  const total = counts.reduce((sum, value) => sum + value, 0) || 1;
  return counts.map((count) => count / total);
}

export function pickEnglishVoice<T extends { lang: string; name: string; default?: boolean }>(
  voices: T[],
): T | undefined {
  const english = voices.filter((voice) => voice.lang.toLowerCase().startsWith("en"));
  if (english.length === 0) return undefined;
  const preferred = english.find((voice) => voice.default);
  return preferred ?? english[0];
}
