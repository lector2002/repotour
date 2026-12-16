import { describe, expect, it } from "vitest";
import { orderParts } from "./layout";

describe("orderParts", () => {
  it("puts flow stops first in order, then the rest", () => {
    const parts = [
      { moduleId: "a" },
      { moduleId: "b" },
      { moduleId: "c" },
      { moduleId: "d" },
    ];
    const ordered = orderParts(parts, { stops: [{ moduleId: "c" }, { moduleId: "a" }] });
    expect(ordered.map((part) => part.moduleId)).toEqual(["c", "a", "b", "d"]);
  });
});
