import { describe, expect, it } from "vitest";
import { mapLimit } from "./pool";

describe("mapLimit", () => {
  it("keeps the input order and runs every item", async () => {
    const result = await mapLimit([1, 2, 3, 4, 5], 2, async (item) => item * 2);
    expect(result).toEqual([2, 4, 6, 8, 10]);
  });

  it("never runs more than the limit at once", async () => {
    let active = 0;
    let peak = 0;
    await mapLimit(Array.from({ length: 20 }, (_, index) => index), 4, async () => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
    });
    expect(peak).toBe(4);
  });

  it("stops the whole run when one item throws", async () => {
    let visited = 0;
    await expect(
      mapLimit([1, 2, 3], 1, async (item) => {
        visited += 1;
        if (item === 2) throw new Error("boom");
        return item;
      }),
    ).rejects.toThrow("boom");
    expect(visited).toBe(2);
  });

  it("handles an empty list and a limit above the item count", async () => {
    expect(await mapLimit([], 8, async () => 1)).toEqual([]);
    expect(await mapLimit(["a", "b"], 50, async (item) => item.toUpperCase())).toEqual(["A", "B"]);
  });

  it("stops starting new items once a failure marks the signal", async () => {
    const signal = { stopped: false };
    let visited = 0;
    await expect(
      mapLimit(
        [1, 2, 3, 4],
        1,
        async (item) => {
          visited += 1;
          if (item === 2) throw new Error("boom");
          return item;
        },
        signal,
      ),
    ).rejects.toThrow("boom");
    expect(visited).toBe(2);
    expect(signal.stopped).toBe(true);
  });
});
