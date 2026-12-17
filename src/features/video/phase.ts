export type RenderPhase = "scene" | "stage" | "frames" | "encode" | "done" | "error";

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
  if (phase === "scene" || phase === "stage") return "preparing";
  if (phase === "frames" || phase === "encode") return "recording";
  if (phase === "done") return "done";
  return "error";
}

export function progressText(phase: RenderPhase, done: number, total: number): string {
  if (phase === "scene") return "Drawing the picture…";
  if (phase === "stage") return "Building the 3D scene…";
  if (phase === "frames") return `Drawing frame ${Math.min(Math.max(done, 0), total)} of ${total}`;
  if (phase === "encode") return "Encoding…";
  return "";
}

export function videoFileUrl(input: { owner: string; repo: string; download?: boolean }): string {
  const params = new URLSearchParams({ owner: input.owner, repo: input.repo });
  if (input.download) params.set("download", "1");
  return `/api/video-file?${params.toString()}`;
}
