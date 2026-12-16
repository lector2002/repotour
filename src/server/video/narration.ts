import type { Slot } from "@/features/video/layout";
import { encodeWav } from "./voice";

export type NarrationLine = { key: string; wav: Buffer };

type DecodedWav = { samples: Float32Array; sampleRate: number };

export function decodeWav(buffer: Buffer): DecodedWav {
  if (buffer.length < 44 || buffer.toString("ascii", 0, 4) !== "RIFF" || buffer.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("Not a WAV file.");
  }
  let offset = 12;
  let sampleRate = 0;
  let channels = 0;
  let bits = 0;
  let dataStart = -1;
  let dataSize = 0;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString("ascii", offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    if (id === "fmt ") {
      channels = buffer.readUInt16LE(offset + 10);
      sampleRate = buffer.readUInt32LE(offset + 12);
      bits = buffer.readUInt16LE(offset + 22);
    } else if (id === "data") {
      dataStart = offset + 8;
      dataSize = Math.min(size, buffer.length - dataStart);
      break;
    }
    offset += 8 + size + (size % 2);
  }
  if (dataStart < 0 || sampleRate <= 0 || bits !== 16 || channels < 1) {
    throw new Error("Unsupported WAV file.");
  }
  const frames = Math.floor(dataSize / (2 * channels));
  const samples = new Float32Array(frames);
  for (let frame = 0; frame < frames; frame += 1) {
    let sum = 0;
    for (let channel = 0; channel < channels; channel += 1) {
      const value = buffer.readInt16LE(dataStart + (frame * channels + channel) * 2);
      sum += value < 0 ? value / 0x8000 : value / 0x7fff;
    }
    samples[frame] = sum / channels;
  }
  return { samples, sampleRate };
}

export function resample(samples: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate || samples.length === 0) return samples;
  const length = Math.max(1, Math.round((samples.length * toRate) / fromRate));
  const out = new Float32Array(length);
  const ratio = fromRate / toRate;
  for (let index = 0; index < length; index += 1) {
    const position = index * ratio;
    const left = Math.floor(position);
    const right = Math.min(left + 1, samples.length - 1);
    const fraction = position - left;
    out[index] = (samples[left] ?? 0) * (1 - fraction) + (samples[right] ?? 0) * fraction;
  }
  return out;
}

function totalMs(slots: Slot[]): number {
  let end = 0;
  for (const slot of slots) {
    end = Math.max(end, slot.startMs + slot.durationMs);
  }
  return end;
}

export function mixNarration(slots: Slot[], lines: NarrationLine[], sampleRate: number): Buffer {
  const durationMs = totalMs(slots);
  const length = Math.max(1, Math.round((durationMs * sampleRate) / 1000));
  const mix = new Float32Array(length);
  const byKey = new Map<string, NarrationLine>();
  for (const line of lines) byKey.set(line.key, line);
  for (const slot of slots) {
    if (!slot.spoken) continue;
    const line = byKey.get(slot.key);
    if (!line) continue;
    let decoded: DecodedWav;
    try {
      decoded = decodeWav(line.wav);
    } catch {
      continue;
    }
    const samples = resample(decoded.samples, decoded.sampleRate, sampleRate);
    const start = Math.round((slot.startMs * sampleRate) / 1000);
    const limit = Math.min(samples.length, length - start);
    for (let index = 0; index < limit; index += 1) {
      const position = start + index;
      if (position < 0) continue;
      const sum = (mix[position] ?? 0) + (samples[index] ?? 0);
      mix[position] = Math.max(-1, Math.min(1, sum));
    }
  }
  return encodeWav(mix, sampleRate);
}
