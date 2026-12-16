export type FfmpegArgsInput = { output: string; audioPath?: string | null };

export function ffmpegArgs(input: FfmpegArgsInput): string[] {
  const args = ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", "30", "-c:v", "mjpeg", "-i", "-"];
  if (input.audioPath) args.push("-i", input.audioPath);
  args.push("-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart");
  if (input.audioPath) args.push("-c:a", "aac", "-b:a", "128k", "-shortest");
  args.push(input.output);
  return args;
}

export function ffmpegPath(): string {
  return process.env.FFMPEG_PATH || "ffmpeg";
}
