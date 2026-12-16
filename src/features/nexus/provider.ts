const FAMILIES: Array<[RegExp, string]> = [
  [/deepseek/i, "DeepSeek"],
  [/glm/i, "GLM"],
  [/qwen/i, "Qwen"],
  [/kimi/i, "Kimi"],
  [/llama/i, "Llama"],
  [/minimax/i, "MiniMax"],
  [/gpt-oss/i, "gpt-oss"],
];

function family(model: string | undefined): string {
  if (!model) return "Model";
  return FAMILIES.find(([pattern]) => pattern.test(model))?.[1] ?? model;
}

type Call = { model?: string; provider?: string };

export function viaLabel(call: Call): string {
  return `${family(call.model)} via ${call.provider}`;
}

export function providerLabel(call: Call): string {
  if (!call.provider) return "Nexus Auto";
  return `${viaLabel(call)} (Nexus at its cap)`;
}

export function routeNote(counts: Array<Call & { calls: number }>): string {
  const total = counts.reduce((sum, entry) => sum + entry.calls, 0);
  const fallback = counts.filter((entry) => entry.provider);
  const moved = fallback.reduce((sum, entry) => sum + entry.calls, 0);
  if (moved === 0) return "Open models only, routed by Nexus Auto.";
  const via = viaLabel(fallback[0]!);
  if (moved === total) return `Open models only. Nexus is at its cap, so every call ran on ${via}.`;
  return `Open models only. Nexus Auto routed ${total - moved} calls, then hit its cap, so ${moved} ran on ${via}.`;
}
