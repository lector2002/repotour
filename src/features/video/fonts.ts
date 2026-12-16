export const FONT_VARS = {
  sans: "--font-instrument-sans",
  body: "--font-inter",
  mono: "--font-jetbrains-mono",
} as const;

const FALLBACKS: Record<keyof typeof FONT_VARS, string> = {
  sans: "'Instrument Sans', ui-sans-serif, system-ui, sans-serif",
  body: "'Inter', ui-sans-serif, system-ui, sans-serif",
  mono: "'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace",
};

export function fontStack(varValue: string, fallback: string): string {
  const cleaned = varValue.trim();
  if (!cleaned) return fallback;
  const families = cleaned
    .split(",")
    .map((family) => family.trim().replace(/^['"]|['"]$/g, ""))
    .filter((family) => family && !family.startsWith("var(--"));
  if (families.length === 0) return fallback;
  const quoted = families.map((family) => (/[ "']/.test(family) ? `"${family}"` : family)).join(", ");
  return `${quoted}, ${fallback}`;
}

export type LoadedFonts = { sans: string; body: string; mono: string };

export async function loadFonts(): Promise<LoadedFonts> {
  const styles = typeof document === "undefined" ? null : getComputedStyle(document.documentElement);
  const sans = fontStack(styles?.getPropertyValue(FONT_VARS.sans) ?? "", FALLBACKS.sans);
  const body = fontStack(styles?.getPropertyValue(FONT_VARS.body) ?? "", FALLBACKS.body);
  const mono = fontStack(styles?.getPropertyValue(FONT_VARS.mono) ?? "", FALLBACKS.mono);

  if (typeof document !== "undefined" && document.fonts) {
    const loads: Promise<unknown>[] = [];
    for (const stack of [sans, body, mono]) {
      const family = stack.split(",")[0]?.trim() ?? stack;
      for (const weight of ["400", "600"]) {
        loads.push(document.fonts.load(`${weight} 16px ${family}`, "RepoTour"));
      }
    }
    await Promise.all(loads);
  }
  return { sans, body, mono };
}
