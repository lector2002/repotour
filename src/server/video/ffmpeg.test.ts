import { describe, expect, it } from "vitest";
import { ffmpegArgs } from "./ffmpeg";

describe("ffmpegArgs", () => {
  it("encodes video without audio", () => {
    expect(ffmpegArgs({ output: "out.mp4" })).toEqual([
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
      "out.mp4",
    ]);
  });
});
