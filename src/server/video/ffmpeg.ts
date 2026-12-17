export type FfmpegArgsInput = { output: string };

export function ffmpegArgs(input: FfmpegArgsInput): string[] {
  return [
    "-y",
    "-loglevel",
    "error",
    "-f",
    "image2pipe",
    "-framerate",
    "30",
    "-c:v",
    "mjpeg",
    "-i",
    "-",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "20",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    input.output,
  ];
}

export function ffmpegPath(): string {
  return process.env.FFMPEG_PATH || "ffmpeg";
}
