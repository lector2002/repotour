import { describe, expect, it } from "vitest";
import { videoIconSchema } from "@/contracts/videoScript";
import { labelFor, ROLES, roleFor } from "./roles";

describe("roleFor", () => {
  it("gives every icon one of the 8 roles", () => {
    for (const icon of videoIconSchema.options) {
      expect(ROLES).toContain(roleFor(icon, 1));
    }
  });

  it("reaches all 8 roles from the icon set", () => {
    const reached = new Set(videoIconSchema.options.map((icon, index) => roleFor(icon, index === 0 ? 0 : 1)));
    reached.add(roleFor("gear", 0));
    expect([...reached].sort()).toEqual([...ROLES].sort());
  });

  it("reads a gear as the app starting only in first place", () => {
    expect(roleFor("gear", 0)).toBe("start");
    expect(roleFor("gear", 2)).toBe("transform");
    expect(roleFor("door", 3)).toBe("start");
  });
});

describe("labelFor", () => {
  it("keeps a part label of 1 to 3 words", () => {
    expect(labelFor("Directs the request", "route")).toBe("Directs the request");
    expect(labelFor("  Router ", "route")).toBe("Router");
  });

  it("falls back to a short role word for longer labels", () => {
    const label = labelFor("Takes the visitor's request", "read");
    expect(label.split(" ").length).toBeLessThanOrEqual(3);
    expect(label).not.toContain("visitor");
  });
});
