import type { Slot } from "@/features/video/layout";

export type SubtitleLine = { key: string; text: string };

function stamp(ms: number): string {
  const total = Math.max(Math.round(ms), 0);
  const hours = Math.floor(total / 3_600_000);
  const minutes = Math.floor((total % 3_600_000) / 60_000);
  const seconds = Math.floor((total % 60_000) / 1000);
  const millis = total % 1000;
  const pad = (value: number, size = 2) => String(value).padStart(size, "0");
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}.${pad(millis, 3)}`;
}

export function toVtt(lines: SubtitleLine[], slots: Slot[]): string {
  const textByKey = new Map(lines.map((line) => [line.key, line.text.replace(/\s+/g, " ").trim()]));
  const cues = slots
    .map((slot) => ({ slot, text: textByKey.get(slot.key) ?? "" }))
    .filter((cue) => cue.text && cue.slot.durationMs > 0)
    .map((cue) => `${stamp(cue.slot.startMs)} --> ${stamp(cue.slot.startMs + cue.slot.durationMs)}\n${cue.text.replace(/-->/g, "->")}`);
  return `WEBVTT\n\n${cues.join("\n\n")}\n`;
}
