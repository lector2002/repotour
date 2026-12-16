import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import type { Depth } from "@/features/player/types";
import type { VideoScript } from "@/contracts";
import { cacheDir } from "@/server/ingest";
import { orderParts, summaryNarration } from "@/features/video/layout";

export const VOICE_MODEL = "kokoro-82m";
const MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";
const VOICE = "af_heart";

export type NarrationLine = { key: string; text: string };

export type VoiceLine = { key: string; durationMs: number; wav: Buffer };

type RawAudio = { audio: Float32Array; sampling_rate: number };
type KokoroModel = {
  generate: (text: string, options: { voice: string; speed?: number }) => Promise<RawAudio>;
};

const manifestEntrySchema = z.object({
  key: z.string(),
  text: z.string(),
  durationMs: z.number(),
});

const manifestSchema = z.object({ lines: z.array(manifestEntrySchema) });
type ManifestEntry = z.infer<typeof manifestEntrySchema>;

let modelPromise: Promise<KokoroModel> | null = null;

function loadModel(): Promise<KokoroModel> {
  if (!modelPromise) {
    modelPromise = import("kokoro-js")
      .then((module) => module.KokoroTTS.from_pretrained(MODEL_ID, { dtype: "fp32", device: "cpu" }))
      .then((model) => model as unknown as KokoroModel)
      .catch((error: unknown) => {
        modelPromise = null;
        throw error;
      });
  }
  return modelPromise;
}

const FALLBACK_CAPTION = "This part of the code helps the project work.";

function pickCaption(caption: Record<Depth, string>, depth: Depth): string {
  const value = caption[depth]?.trim();
  if (value) return value;
  return caption.developer?.trim() || caption.beginner?.trim() || caption.expert?.trim() || FALLBACK_CAPTION;
}

export function narrationLines(script: VideoScript, depth: Depth): NarrationLine[] {
  const lines: NarrationLine[] = [];
  const push = (key: string, text: string) => {
    const trimmed = text.trim();
    if (trimmed) lines.push({ key, text: trimmed });
  };

  const partIds = new Set(script.parts.map((part) => part.moduleId));
  const keptStops = (script.flow?.stops ?? []).filter((stop) => partIds.has(stop.moduleId));
  const flow =
    script.flow && keptStops.length >= 2 ? { subject: script.flow.subject, stops: keptStops } : null;
  const parts = orderParts(script.parts, flow);

  push("title", pickCaption(script.tagline, depth));
  push("story", pickCaption(script.story.caption, depth));
  parts.forEach((part, index) => push(`part-${index}`, pickCaption(part.caption, depth)));
  flow?.stops.forEach((stop, index) => push(`flow-${index}`, pickCaption(stop.caption, depth)));
  script.steps.forEach((step, index) => push(`step-${index}`, pickCaption(step.caption, depth)));
  push("summary", summaryNarration(script.startHere[0]?.file));
  return lines;
}

export function encodeWav(samples: Float32Array, sampleRate: number): Buffer {
  const dataSize = samples.length * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write("RIFF", 0, "ascii");
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8, "ascii");
  buffer.write("fmt ", 12, "ascii");
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36, "ascii");
  buffer.writeUInt32LE(dataSize, 40);
  for (let index = 0; index < samples.length; index += 1) {
    const value = Math.max(-1, Math.min(1, samples[index] ?? 0));
    buffer.writeInt16LE(Math.round(value < 0 ? value * 0x8000 : value * 0x7fff), 44 + index * 2);
  }
  return buffer;
}

function voiceDir(owner: string, repo: string, sha: string, depth: Depth): string {
  return join(cacheDir(owner, repo, sha), "voice", depth);
}

async function readManifest(dir: string): Promise<Map<string, ManifestEntry>> {
  try {
    const parsed = manifestSchema.safeParse(JSON.parse(await readFile(join(dir, "manifest.json"), "utf8")));
    if (!parsed.success) return new Map();
    return new Map(parsed.data.lines.map((entry) => [entry.key, entry]));
  } catch {
    return new Map();
  }
}

async function writeManifest(dir: string, entries: ManifestEntry[]): Promise<void> {
  await writeFile(join(dir, "manifest.json"), JSON.stringify({ lines: entries }), "utf8");
}

export async function generateVoice(
  owner: string,
  repo: string,
  sha: string,
  script: VideoScript,
  depth: Depth,
): Promise<VoiceLine[]> {
  const dir = voiceDir(owner, repo, sha, depth);
  await mkdir(dir, { recursive: true });
  const manifest = await readManifest(dir);
  const lines = narrationLines(script, depth);
  const out: VoiceLine[] = [];
  const nextManifest: ManifestEntry[] = [];

  for (const line of lines) {
    const wavPath = join(dir, `${line.key}.wav`);
    const cached = manifest.get(line.key);
    if (cached && cached.text === line.text) {
      try {
        const wav = await readFile(wavPath);
        out.push({ key: line.key, durationMs: cached.durationMs, wav });
        nextManifest.push(cached);
        continue;
      } catch {
        manifest.delete(line.key);
      }
    }

    const model = await loadModel();
    const audio = await model.generate(line.text, { voice: VOICE });
    const wav = encodeWav(audio.audio, audio.sampling_rate);
    const durationMs = Math.max(1, Math.round((audio.audio.length / audio.sampling_rate) * 1000));
    await writeFile(wavPath, wav);
    const entry: ManifestEntry = { key: line.key, text: line.text, durationMs };
    nextManifest.push(entry);
    out.push({ key: line.key, durationMs, wav });
  }

  await writeManifest(dir, nextManifest);
  return out;
}
