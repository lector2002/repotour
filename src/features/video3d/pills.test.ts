import { describe, expect, it } from "vitest";
import { showsPill, stationPillAlpha } from "./pills";

const state = { rise: 1, activeStation: 2, stepPart: 1 };

describe("station name pills", () => {
  it("fade in with each part as it rises in the big picture", () => {
    expect(stationPillAlpha("big-picture", 0, { ...state, rise: 0 })).toBe(0);
    expect(stationPillAlpha("big-picture", 0, { ...state, rise: 1 })).toBe(1);
  });

  it("show only the station the request is at in the main flow", () => {
    expect(stationPillAlpha("main-flow", 2, state)).toBe(1);
    expect(stationPillAlpha("main-flow", 0, state)).toBe(0);
  });

  it("show only the explained station in a code step", () => {
    expect(stationPillAlpha("steps", 1, state)).toBe(1);
    expect(stationPillAlpha("steps", 2, state)).toBe(0);
  });

  it("are hidden in the title and the story", () => {
    expect(stationPillAlpha("title", 0, state)).toBe(0);
    expect(stationPillAlpha("story", 0, state)).toBe(0);
  });
});

describe("other pills", () => {
  it("keep the card pill for the flow and the story pills for the story", () => {
    expect(showsPill("main-flow", "card")).toBe(true);
    expect(showsPill("story", "story")).toBe(true);
    expect(showsPill("story", "actor")).toBe(true);
    expect(showsPill("story", "project")).toBe(true);
    expect(showsPill("story", "card")).toBe(false);
  });
});
