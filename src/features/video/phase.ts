export type RenderPhase = "script" | "voice" | "stage" | "frames" | "encode" | "done" | "error";

export type DialogPhase = "setup" | "preparing" | "recording" | "done" | "error";

export type RepoVideoState = {
  status: "idle" | "recording" | "done" | "error";
  progress: number;
  mime: string;
  size: number;
  durationMs: number;
  error?: string;
};

export function dialogPhase(phase: RenderPhase): DialogPhase {
  if (phase === "script" || phase === "voice" || phase === "stage") return "preparing";
  if (phase === "frames" || phase === "encode") return "recording";
  if (phase === "done") return "done";
  return "error";
}

export function progressText(phase: RenderPhase, done: number, total: number): string {
  if (phase === "script") return "Writing the script with Nexus…";
  if (phase === "voice") return "Recording the voice…";
  if (phase === "stage") return "Building the 3D scene…";
  if (phase === "frames") return `Drawing frame ${Math.min(Math.max(done, 0), total)} of ${total}`;
  if (phase === "encode") return "Encoding…";
  return "";
}

export function videoFileUrl(input: {
  owner: string;
  repo: string;
  depth: string;
  voice: boolean;
  download?: boolean;
  subtitles?: boolean;
}): string {
  const params = new URLSearchParams({
    owner: input.owner,
    repo: input.repo,
    depth: input.depth,
    voice: input.voice ? "1" : "0",
  });
  if (input.download) params.set("download", "1");
  if (input.subtitles) params.set("kind", "vtt");
  return `/api/video-file?${params.toString()}`;
}
