import { describe, expect, it } from "vitest";
import type { NexusEvent } from "@/contracts";
import { currentStage, fileCountOf, rememberedFileCount, stageCounts, stageStatusText } from "./stages";

function event(stage: NexusEvent["stage"], label = "x"): NexusEvent {
  return { id: stage + Math.random(), stage, label, status: "done", startedAt: 0, recorded: false };
}

describe("currentStage", () => {
  it("starts at read files", () => {
    expect(currentStage([], null, false)).toBe(0);
  });

  it("follows the furthest event stage", () => {
    expect(currentStage([event("ingest"), event("file")], null, false)).toBe(0);
    expect(currentStage([event("file"), event("architecture")], null, false)).toBe(1);
    expect(currentStage([event("architecture"), event("tour")], null, false)).toBe(2);
  });

  it("reads the narration progress message as the last stage", () => {
    expect(
      currentStage([event("architecture")], { message: "Writing narration at two depths", done: 0, total: 3 }, false),
    ).toBe(2);
  });

  it("marks every stage done when the run completes", () => {
    expect(currentStage([], null, true)).toBe(3);
  });

  it("walks the stages of a replayed run as its events arrive", () => {
    const replay = { message: "Replaying recorded run", done: 2, total: 176 };
    expect(currentStage([event("ingest")], replay, false)).toBe(0);
    expect(currentStage([event("ingest"), event("file"), event("architecture")], replay, false)).toBe(1);
    expect(currentStage([event("architecture"), event("tour"), event("depth")], replay, false)).toBe(2);
  });
});

describe("stageCounts", () => {
  it("counts summarized files once the file total is known", () => {
    expect(stageCounts(0, { message: "src/a.ts", done: 4, total: 9 }, [])).toEqual({ done: 4, total: 9 });
    expect(stageCounts(0, { message: "Summarizing 9 files", done: 0, total: 9 }, [])).toEqual({ done: 0, total: 9 });
    expect(stageCounts(0, null, [])).toBeNull();
  });

  it("counts a recorded replay as calls from the replay progress", () => {
    const progress = { message: "Replaying recorded run", done: 5, total: 176 };
    expect(stageCounts(0, progress, [])).toEqual({ done: 5, total: 176, unit: "calls" });
    expect(stageCounts(1, progress, [event("architecture")])).toEqual({ done: 5, total: 176, unit: "calls" });
    expect(stageCounts(2, progress, [event("architecture"), event("tour")])).toEqual({
      done: 5,
      total: 176,
      unit: "calls",
    });
  });

  it("moves the replay bar from start to finish as the counter grows", () => {
    const early = stageCounts(0, { message: "Replaying recorded run", done: 1, total: 176 }, []);
    const late = stageCounts(2, { message: "Replaying recorded run", done: 170, total: 176 }, [event("tour")]);
    expect(early?.done).toBe(1);
    expect(late?.done).toBe(170);
    expect((early?.done ?? 0) < (late?.done ?? 0)).toBe(true);
  });

  it("counts finished depth calls once the first one lands", () => {
    const progress = { message: "Writing narration at two depths", done: 0, total: 13 };
    expect(stageCounts(2, progress, [])).toBeNull();
    expect(stageCounts(2, progress, [event("depth"), event("depth")])).toEqual({ done: 2, total: 13 });
  });
});

describe("fileCountOf", () => {
  it("reads the file total from file-stage progress only", () => {
    expect(fileCountOf({ message: "Summarizing 63 files", done: 0, total: 63 })).toBe(63);
    expect(fileCountOf({ message: "src/a.ts", done: 1, total: 63 })).toBe(63);
    expect(fileCountOf({ message: "Replaying recorded run", done: 1, total: 176 })).toBeNull();
    expect(fileCountOf({ message: "Writing narration at two depths", done: 0, total: 13 })).toBeNull();
    expect(fileCountOf(null)).toBeNull();
  });

  it("keeps the file count during narration progress", () => {
    const ingest = event("ingest", "Filter + rank 142 files");
    const narration = { message: "Writing narration at two depths", done: 0, total: 13 };
    expect(fileCountOf(narration, [ingest])).toBe(142);
  });
});

describe("rememberedFileCount", () => {
  const key = "BurntSushi/ripgrep";

  it("keeps the last count when the progress goes back to a count-less message", () => {
    const shown = rememberedFileCount(key, { message: "src/a.ts", done: 1, total: 142 }, [], null);
    expect(shown).toEqual({ key, count: 142 });
    const cacheHit = rememberedFileCount(key, { message: "Cache hit", done: 0, total: 0 }, [], shown);
    expect(cacheHit?.count).toBe(142);
  });

  it("keeps the count across narration with a cache-hit ingest", () => {
    const ingest = event("ingest", "Cache hit for BurntSushi/ripgrep");
    const narration = { message: "Writing narration at two depths", done: 0, total: 13 };
    const shown = rememberedFileCount(key, narration, [ingest], { key, count: 142 });
    expect(shown?.count).toBe(142);
  });

  it("drops the count when the repo changes", () => {
    const shown = rememberedFileCount("other/repo", null, [], { key, count: 142 });
    expect(shown).toBeNull();
  });
});

describe("stageStatusText", () => {
  it("shows Starting… only before the first event", () => {
    expect(stageStatusText(null, [])).toBe("Starting…");
  });

  it("shows Working… on a current stage without a counter once events exist", () => {
    expect(stageStatusText(null, [event("file")])).toBe("Working…");
    expect(stageStatusText(null, [event("ingest"), event("architecture")])).toBe("Working…");
  });

  it("shows the counter when one exists", () => {
    expect(stageStatusText({ done: 4, total: 9 }, [event("file")])).toBe("4 / 9");
    expect(stageStatusText({ done: 5, total: 176, unit: "calls" }, [event("ingest")])).toBe("5 / 176 calls");
  });
});
