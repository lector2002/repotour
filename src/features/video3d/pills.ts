import type { SceneKind } from "@/features/video/layout";
import { labelAlphaForRise } from "./labels";

export type PillTarget = "card" | "story" | "actor" | "project";

export function showsPill(sceneKind: SceneKind, target: PillTarget): boolean {
  if (target === "card") return sceneKind === "main-flow";
  return sceneKind === "story";
}

export function stationPillAlpha(
  sceneKind: SceneKind,
  partIndex: number,
  state: { rise: number; activeStation: number; stepPart: number },
): number {
  if (sceneKind === "big-picture") return labelAlphaForRise(state.rise);
  if (sceneKind === "main-flow") return partIndex === state.activeStation ? 1 : 0;
  if (sceneKind === "steps") return partIndex === state.stepPart ? 1 : 0;
  if (sceneKind === "summary") return 1;
  return 0;
}
