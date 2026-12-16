import { z } from "zod";
import { latestTourSha } from "@/server/analyze/store";
import { readVideoScript } from "@/server/video/script";
import { generateVoice, VOICE_MODEL } from "@/server/video/voice";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({
  owner: z.string().min(1).max(120),
  repo: z.string().min(1).max(120),
  depth: z.enum(["beginner", "developer", "expert"]),
});

const NOTICE = "The voice could not be made, so this video is silent. Turn on subtitles in the player to read the words.";

export async function POST(request: Request): Promise<Response> {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ lines: [], notice: NOTICE });
    }

    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ lines: [], notice: NOTICE });
    }

    const { owner, repo, depth } = parsed.data;
    const sha = await latestTourSha(owner, repo);
    if (!sha) {
      return Response.json({ lines: [], notice: NOTICE });
    }

    const script = await readVideoScript(owner, repo, sha);
    if (!script) {
      return Response.json({ lines: [], notice: NOTICE });
    }

    const lines = await generateVoice(owner, repo, sha, script, depth);
    return Response.json({
      voice: VOICE_MODEL,
      lines: lines.map((line) => ({
        key: line.key,
        durationMs: line.durationMs,
        wav: line.wav.toString("base64"),
      })),
    });
  } catch {
    return Response.json({ lines: [], notice: NOTICE });
  }
}
