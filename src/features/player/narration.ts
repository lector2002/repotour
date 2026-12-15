export const ADVANCE_GAP_MS = 700;

export function estimateNarrationMs(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(4500, words * 380);
}

export function fallbackNarrationMs(text: string): number {
  return estimateNarrationMs(text) * 2;
}

export function pickEnglishVoice<T extends { lang: string; name: string; default?: boolean }>(
  voices: T[],
): T | undefined {
  const english = voices.filter((voice) => voice.lang.toLowerCase().startsWith("en"));
  if (english.length === 0) return undefined;
  const preferred = english.find((voice) => voice.default);
  return preferred ?? english[0];
}
