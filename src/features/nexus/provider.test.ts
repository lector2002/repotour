import { describe, expect, it } from "vitest";
import { providerLabel, routeNote } from "./provider";

describe("providerLabel", () => {
  it("names the fallback provider and the model family, never Nexus as the router", () => {
    const label = providerLabel({ model: "deepseek-v4.1-flash", provider: "OpenDesign" });
    expect(label).toBe("DeepSeek via OpenDesign (Nexus at its cap)");
    expect(label).not.toMatch(/routed by Nexus|Nexus Auto/);
  });

  it("labels a call without a provider as Nexus Auto", () => {
    expect(providerLabel({ model: "accounts/fireworks/models/glm-5p3" })).toBe("Nexus Auto");
  });

  it("falls back to the raw model id when the family is unknown", () => {
    expect(providerLabel({ model: "mystery-7b", provider: "OpenDesign" })).toBe("mystery-7b via OpenDesign (Nexus at its cap)");
  });
});

describe("routeNote", () => {
  it("keeps the Nexus line when no call fell back", () => {
    expect(routeNote([{ model: "glm-5p3", calls: 4 }])).toBe("Open models only, routed by Nexus Auto.");
  });

  it("says every call ran on the fallback when Nexus answered none", () => {
    const note = routeNote([{ model: "deepseek-v4.1-flash", provider: "OpenDesign", calls: 9 }]);
    expect(note).toBe("Open models only. Nexus is at its cap, so every call ran on DeepSeek via OpenDesign.");
  });

  it("splits the count when the cap came mid-run", () => {
    const note = routeNote([
      { model: "deepseek-v4.1-flash", provider: "OpenDesign", calls: 6 },
      { model: "glm-5p3", calls: 3 },
    ]);
    expect(note).toBe("Open models only. Nexus Auto routed 3 calls, then hit its cap, so 6 ran on DeepSeek via OpenDesign.");
  });
});
