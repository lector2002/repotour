import { describe, expect, it } from "vitest";
import { videoIconSchema } from "@/contracts";
import { kindForIcon } from "./kind";

describe("kindForIcon", () => {
  it("maps every video icon to a kind", () => {
    const expected: Record<string, string> = {
      door: "entry",
      route: "router",
      gear: "core",
      inbox: "reader",
      outbox: "sender",
      eye: "view",
      wrench: "util",
      database: "data",
      terminal: "cli",
      shield: "check",
      search: "search",
    };
    for (const icon of videoIconSchema.options) {
      expect(kindForIcon(icon)).toBe(expected[icon] ?? "generic");
    }
  });

  it("falls back to generic for an unknown icon", () => {
    expect(kindForIcon("mystery")).toBe("generic");
  });
});
