import { describe, expect, it } from "vitest";
import {
  LABEL_HEIGHT,
  LABEL_STEP,
  labelAlphaForRise,
  labelsIntersect,
  placeLabels,
  WORDMARK_BOX,
  type LabelRequest,
} from "./labels";

const BAND_TOP = 900;

function request(key: string, x: number, y: number, width = 240): LabelRequest {
  return { key, text: key, x, y, width };
}

describe("placeLabels", () => {
  it("never overlaps two returned boxes", () => {
    const requests = [
      request("a", 400, 420),
      request("b", 420, 430),
      request("c", 440, 440),
      request("d", 460, 450, 320),
      request("e", 300, 460),
    ];
    const boxes = placeLabels(requests, BAND_TOP, 1920);
    expect(boxes).toHaveLength(requests.length);
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        expect(labelsIntersect(boxes[i]!, boxes[j]!)).toBe(false);
      }
    }
  });

  it("keeps every box out of the caption band", () => {
    const requests = [request("a", 900, 880), request("b", 950, 870), request("c", 1000, 860)];
    const boxes = placeLabels(requests, BAND_TOP, 1920);
    for (const box of boxes) {
      expect(box.y + box.height).toBeLessThanOrEqual(BAND_TOP);
    }
  });

  it("lifts colliding labels up in 8 px steps", () => {
    const boxes = placeLabels([request("a", 500, 300), request("b", 500, 305)], BAND_TOP, 1920);
    const anchor = boxes.find((box) => box.key === "a")!;
    const lifted = boxes.find((box) => box.key === "b")!;
    expect(anchor.y).toBeCloseTo(300 - LABEL_HEIGHT / 2, 5);
    const gap = anchor.y - (lifted.y + LABEL_HEIGHT);
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThan(LABEL_STEP);
  });

  it("keeps labels inside the frame horizontally", () => {
    const boxes = placeLabels([request("left", 40, 300, 400), request("right", 1900, 300, 400)], BAND_TOP, 1920);
    for (const box of boxes) {
      expect(box.x).toBeGreaterThanOrEqual(24);
      expect(box.x + box.width).toBeLessThanOrEqual(1920 - 24);
    }
  });

  it("never draws a label whose box intersects a panel mask", () => {
    const panel = { x: 860, y: 170, width: 980, height: 780 };
    const boxes = placeLabels(
      [request("under", 1000, 300), request("clear", 400, 300)],
      BAND_TOP,
      1920,
      [panel],
    );
    expect(boxes.map((box) => box.key)).toEqual(["clear"]);
    for (const box of boxes) {
      expect(labelsIntersect(box, panel)).toBe(false);
    }
  });

  it("never overlaps the wordmark", () => {
    const boxes = placeLabels([request("corner", 120, 20), request("ok", 600, 300)], BAND_TOP, 1920);
    for (const box of boxes) {
      expect(labelsIntersect(box, WORDMARK_BOX)).toBe(false);
    }
  });
});

describe("labelAlphaForRise", () => {
  it("hides labels until the object has risen past 60%", () => {
    expect(labelAlphaForRise(0)).toBe(0);
    expect(labelAlphaForRise(0.59)).toBe(0);
    expect(labelAlphaForRise(0.6)).toBe(0);
  });

  it("fades labels in as the object finishes rising", () => {
    const mid = labelAlphaForRise(0.8);
    const full = labelAlphaForRise(1);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(full);
    expect(full).toBe(1);
    expect(labelAlphaForRise(1.4)).toBe(1);
  });
});
