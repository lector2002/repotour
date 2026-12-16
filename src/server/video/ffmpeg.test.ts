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

  it("adds the narration wav and aac audio when audio is present", () => {
    expect(ffmpegArgs({ output: "out.mp4", audioPath: "voice.wav" })).toEqual([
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
      "-i",
      "voice.wav",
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
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-shortest",
      "out.mp4",
    ]);
  });
});
