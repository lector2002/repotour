import { describe, expect, it } from "vitest";
import type { Slot } from "@/features/video/layout";
import { mixNarration } from "./narration";
import { encodeWav } from "./voice";

function tone(samples: number, sampleRate: number, value: number): Buffer {
  return encodeWav(new Float32Array(samples).fill(value), sampleRate);
}

function slot(key: string, startMs: number, durationMs: number, spoken = true): Slot {
  return { key, startMs, durationMs, spoken };
}

function samplesOf(wav: Buffer): number[] {
  const out: number[] = [];
  for (let offset = 44; offset + 2 <= wav.length; offset += 2) out.push(wav.readInt16LE(offset));
  return out;
}

describe("mixNarration", () => {
  it("places each line at its slot start and pads to the total length", () => {
    const wav = mixNarration(
      [slot("title", 500, 500), slot("story", 1000, 500)],
      [{ key: "title", wav: tone(500, 1000, 0.5) }],
      1000,
    );
    expect(wav.toString("ascii", 0, 4)).toBe("RIFF");
    expect(wav.readUInt32LE(24)).toBe(1000);
    const samples = samplesOf(wav);
    expect(samples).toHaveLength(1500);
    expect(samples.slice(0, 499).every((value) => value === 0)).toBe(true);
    expect(samples[500]).toBe(Math.round(0.5 * 0x7fff));
    expect(samples[998]).toBe(Math.round(0.5 * 0x7fff));
    expect(samples[999]).toBe(Math.round(0.5 * 0x7fff));
    expect(samples[1000]).toBe(0);
    expect(samples[1499]).toBe(0);
  });

  it("resamples a line from another sample rate", () => {
    const wav = mixNarration(
      [slot("title", 0, 100)],
      [{ key: "title", wav: tone(4, 2000, 0.25) }],
      1000,
    );
    const samples = samplesOf(wav);
    expect(samples).toHaveLength(100);
    expect(samples[0]).toBe(Math.round(0.25 * 0x7fff));
    expect(samples[1]).toBe(Math.round(0.25 * 0x7fff));
  });

  it("clips the sum of overlapping lines to the 16-bit range", () => {
    const wav = mixNarration(
      [slot("a", 0, 10), slot("b", 0, 10)],
      [
        { key: "a", wav: tone(10, 1000, 0.9) },
        { key: "b", wav: tone(10, 1000, 0.9) },
      ],
      1000,
    );
    const samples = samplesOf(wav);
    expect(samples[0]).toBe(0x7fff);
    expect(samples[9]).toBe(0x7fff);
  });

  it("skips silent slots and lines without audio", () => {
    const wav = mixNarration(
      [slot("a", 0, 10, false), slot("b", 0, 10), slot("c", 0, 10)],
      [{ key: "b", wav: tone(10, 1000, 0.25) }],
      1000,
    );
    expect(samplesOf(wav)[0]).toBe(Math.round(0.25 * 0x7fff));
  });

  it("returns a wav of the slot total even with no lines", () => {
    const wav = mixNarration([slot("a", 0, 50)], [], 1000);
    expect(samplesOf(wav)).toHaveLength(50);
    expect(samplesOf(wav).every((value) => value === 0)).toBe(true);
  });
});
