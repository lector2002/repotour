import { describe, expect, it } from "vitest";
import { flowTrailLabels, trailFontSize } from "./trail";

const part = (moduleId: string, label: string) => ({ moduleId, label });

describe("flowTrailLabels", () => {
  it("names each flow stop with the label of its part, in flow order", () => {
    const parts = [part("a", "Starts the app"), part("b", "Reads the request"), part("c", "Sends the page")];
    const stops = [{ moduleId: "c" }, { moduleId: "a" }, { moduleId: "b" }];
    expect(flowTrailLabels(parts, stops)).toEqual(["Sends the page", "Starts the app", "Reads the request"]);
  });

  it("skips a stop whose part is not shown", () => {
    expect(flowTrailLabels([part("a", "A")], [{ moduleId: "a" }, { moduleId: "x" }])).toEqual(["A"]);
  });
});

describe("trailFontSize", () => {
  it("uses the largest size at which the whole trail fits", () => {
    const measure = (size: number) => size * 30;
    expect(trailFontSize(measure, 1700)).toBe(56);
    expect(trailFontSize(measure, 1200)).toBe(40);
  });

  it("falls back to the smallest size when nothing fits", () => {
    expect(trailFontSize(() => 99999, 1700)).toBe(32);
  });
});
