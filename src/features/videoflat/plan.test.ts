import { describe, expect, it } from "vitest";
import type { VideoScript } from "@/contracts";
import { buildPlan, firstSentence, MAX_TILES, planLines } from "./plan";

const caption = (text: string) => ({ beginner: text, developer: `Dev: ${text}`, expert: `Expert: ${text}` });

function script(overrides: Partial<VideoScript> = {}): VideoScript {
  return {
    version: 5,
    source: "nexus",
    tagline: caption("A toolkit developers use to build website servers."),
    story: { actor: "A visitor", actorIcon: "phone", input: "asks for a page", output: "gets the page", caption: caption("Visitors get pages.") },
    parts: [
      { moduleId: "core", label: "Starts the app", icon: "gear", caption: caption("Creates the app.") },
      { moduleId: "router", label: "Directs the request", icon: "route", caption: caption("Picks the code that answers. Then it waits") },
      { moduleId: "extra", label: "Helpers", icon: "wrench", caption: caption("Small tools.") },
    ],
    flow: {
      subject: "the visitor's request",
      stops: [
        { moduleId: "router", caption: caption("Arrives.") },
        { moduleId: "core", caption: caption("Answered.") },
      ],
    },
    steps: [{ file: "lib/router.js", lines: [1, 4], title: "Router", focusLine: 2, callout: "picks", caption: caption("Step.") }],
    startHere: [{ file: "lib/express.js", why: "Start." }],
    ...overrides,
  };
}

const meta = { owner: "expressjs", repo: "express" };

describe("buildPlan", () => {
  it("puts the flow stops first as tiles, then the other parts", () => {
    const plan = buildPlan(script(), "beginner", meta);
    expect(plan.tiles.map((tile) => tile.label)).toEqual(["Directs the request", "Starts the app", "Helpers"]);
  });

  it("keeps at most 5 tiles", () => {
    const parts = Array.from({ length: 7 }, (_, index) => ({ moduleId: `m${index}`, label: `Part ${index}`, icon: "box" as const, caption: caption("Does a job.") }));
    expect(buildPlan(script({ parts, flow: null }), "beginner", meta).tiles).toHaveLength(MAX_TILES);
  });

  it("tells a flow tile by its step on the journey, and any other tile by what the part does", () => {
    const plan = buildPlan(script(), "beginner", meta);
    expect(plan.tiles.map((tile) => tile.caption)).toEqual(["Arrives.", "Answered.", "Small tools."]);
  });

  it("uses one sentence per caption, so a cut-off second sentence is dropped", () => {
    const plan = buildPlan(script({ flow: null }), "beginner", meta);
    expect(plan.tiles[1]?.caption).toBe("Picks the code that answers.");
  });

  it("follows the flow subject in the overview, or lists the parts when there is no flow", () => {
    expect(buildPlan(script(), "beginner", meta).overview).toBe("The envelope is the visitor's request: watch it go from start to finish.");
    expect(buildPlan(script({ flow: null }), "beginner", meta).overview).toBe("Here are the main parts of express, in order.");
  });

  it("moves a document for terminal tools and an envelope for everything else", () => {
    expect(buildPlan(script(), "beginner", meta).traveller).toBe("envelope");
    const terminal = script({ story: { ...script().story, actorIcon: "terminal" } });
    expect(buildPlan(terminal, "beginner", meta).traveller).toBe("doc");
  });

  it("reads the captions for the chosen depth", () => {
    expect(buildPlan(script(), "expert", meta).tiles[1]?.caption).toBe("Expert: Answered.");
  });
});

describe("planLines", () => {
  it("never says the same sentence twice and never repeats a tile label as its caption", () => {
    const plan = buildPlan(script(), "beginner", meta);
    const texts = planLines(plan).map((line) => line.text);
    expect(new Set(texts).size).toBe(texts.length);
    for (const tile of plan.tiles) expect(tile.caption.toLowerCase()).not.toBe(tile.label.toLowerCase());
  });

  it("keys the voice lines by scene: title, overview, one per tile, recap, end card", () => {
    const plan = buildPlan(script(), "beginner", meta);
    expect(planLines(plan).map((line) => line.key)).toEqual(["title", "story", ...plan.tiles.map((tile) => tile.key), "recap", "summary"]);
  });
});

describe("firstSentence", () => {
  it("keeps dots inside words like file names", () => {
    expect(firstSentence("Skips .git and ky.get calls. More here")).toBe("Skips .git and ky.get calls.");
  });

  it("returns text without an end mark as it is", () => {
    expect(firstSentence("A helper apps use")).toBe("A helper apps use");
  });
});
