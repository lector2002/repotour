import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { TourSpec } from "@/contracts";
import { latestTourSha, readTour } from "@/server/analyze/store";
import { buildScenePrompt, repairScene } from "./scene";

const hasExpress = existsSync(join(process.cwd(), "cache", "expressjs__express"));

function makeSpec(): TourSpec {
  return {
    version: 1,
    meta: { source: "github", owner: "acme", repo: "widgets", sha: "abc", branch: "main", fileCount: 4, totalFiles: 4, fetchedAt: 0 },
    overview: "A small server that answers page requests.",
    modules: [
      { id: "front", name: "Front", description: "Takes requests.", files: ["src/index.ts", "src/server.ts"] },
      { id: "routes", name: "Routes", description: "Picks a handler.", files: ["src/routes.ts"] },
      { id: "answers", name: "Answers", description: "Builds the page.", files: ["src/page.ts"] },
    ],
    moduleEdges: [],
    flows: [
      {
        id: "page",
        title: "A page request",
        summary: "A request becomes a page.",
        steps: [
          { moduleId: "front", file: "src/index.ts", note: "The request arrives." },
          { moduleId: "routes", file: "src/routes.ts", note: "A route is picked." },
        ],
      },
    ],
    steps: [
      {
        id: "step-index",
        title: "Request arrives",
        moduleId: "front",
        file: "src/index.ts",
        lines: [10, 20],
        narration: { beginner: "A", developer: "B", expert: "C" },
      },
      {
        id: "step-routes",
        title: "Pick a route",
        moduleId: "routes",
        file: "src/routes.ts",
        lines: [30, 42],
        narration: { beginner: "A", developer: "B", expert: "C" },
      },
    ],
    files: [
      { path: "src/index.ts", role: "entry", summary: "Entry.", symbols: [] },
      { path: "src/server.ts", role: "core", summary: "Server.", symbols: [] },
      { path: "src/routes.ts", role: "route", summary: "Routes.", symbols: [] },
      { path: "src/page.ts", role: "core", summary: "Page.", symbols: [] },
    ],
  };
}

function replyWith(stations: Array<{ id: string; module: string }>, steps: Array<{ station: string; file: string }>) {
  return {
    title: "A tiny picture",
    ball: "a page request",
    stations: stations.map((entry) => ({
      id: entry.id,
      name: "Front door",
      sentence: "Takes the request first.",
      kind: "Entry ",
      module: entry.module,
    })),
    steps: steps.map((entry) => ({
      station: entry.station,
      say: "The request moves on to the next part.",
      carrying: "a page request",
      file: entry.file,
    })),
  };
}

describe("buildScenePrompt", () => {
  it.skipIf(!hasExpress)("includes every Express flow title and stays under 14000 characters", async () => {
    const sha = await latestTourSha("expressjs", "express");
    const spec = sha ? await readTour("expressjs", "express", sha) : null;
    expect(spec).not.toBeNull();
    const prompt = buildScenePrompt(spec!);
    for (const flow of spec!.flows) expect(prompt.user).toContain(flow.title);
    expect(prompt.user.length).toBeLessThan(14000);
    expect(prompt.system).toContain("You draw a tiny picture story of one software project for a person who has never written code.");
  });

  it("cuts module files first when the analysis is too long", () => {
    const spec = makeSpec();
    spec.modules[0]!.files = Array.from({ length: 40 }, (_, index) => `src/very-long-module-folder-name/file-${index}.ts`);
    const prompt = buildScenePrompt(spec);
    expect(prompt.user.length).toBeLessThanOrEqual(14000);
    expect(prompt.user).not.toContain("file-39.ts");
    expect(prompt.user).toContain("The request arrives.");
  });

  it("trims flow notes and the overview when the analysis is still too long", () => {
    const spec = makeSpec();
    spec.overview = "x".repeat(20000);
    const prompt = buildScenePrompt(spec);
    expect(prompt.user.length).toBeLessThanOrEqual(14000);
    expect(prompt.user).toContain("A page request");
  });
});

describe("repairScene", () => {
  it("drops a repeated station in a row", () => {
    const spec = makeSpec();
    const reply = replyWith(
      [{ id: "door", module: "front" }, { id: "list", module: "routes" }, { id: "page", module: "answers" }],
      [
        { station: "door", file: "src/index.ts" },
        { station: "door", file: "src/index.ts" },
        { station: "list", file: "src/routes.ts" },
        { station: "page", file: "src/page.ts" },
        { station: "door", file: "src/index.ts" },
      ],
    );
    const repaired = repairScene(reply, spec) as { steps: Array<{ station: string }> };
    expect(repaired.steps.map((step) => step.station)).toEqual(["door", "list", "page", "door"]);
  });

  it("cuts 8 stations down to the 6 used first", () => {
    const spec = makeSpec();
    const ids = ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"];
    const reply = replyWith(
      ids.map((id) => ({ id, module: "front" })),
      ids.map((id) => ({ station: id, file: "src/index.ts" })),
    );
    const repaired = repairScene(reply, spec) as { stations: Array<{ id: string }>; steps: Array<{ station: string }> };
    expect(repaired.stations.map((entry) => entry.id)).toEqual(["s1", "s2", "s3", "s4", "s5", "s6"]);
    expect(repaired.steps.map((step) => step.station)).toEqual(["s1", "s2", "s3", "s4", "s5", "s6"]);
  });

  it("fixes an unknown file to the first file of the station's module", () => {
    const spec = makeSpec();
    const reply = replyWith(
      [{ id: "door", module: "front" }, { id: "list", module: "routes" }],
      [
        { station: "door", file: "src/index.ts" },
        { station: "list", file: "src/made-up.ts" },
        { station: "door", file: "src/index.ts" },
        { station: "list", file: "src/routes.ts" },
        { station: "door", file: "src/index.ts" },
      ],
    );
    const repaired = repairScene(reply, spec) as { steps: Array<{ station: string; file: string }> };
    expect(repaired.steps[1]!.file).toBe("src/routes.ts");
    const noFiles = makeSpec();
    noFiles.modules[1]!.files = [];
    const empty = repairScene(reply, noFiles) as { steps: Array<{ file: string }> };
    expect(empty.steps[1]!.file).toBe("");
  });

  it("takes lines from the matching tour step and drops the model's own", () => {
    const spec = makeSpec();
    const reply = replyWith(
      [{ id: "door", module: "front" }, { id: "list", module: "routes" }],
      [
        { station: "door", file: "src/index.ts" },
        { station: "list", file: "src/routes.ts" },
        { station: "door", file: "src/server.ts" },
        { station: "list", file: "src/routes.ts" },
        { station: "door", file: "src/index.ts" },
      ],
    );
    (reply.steps[0] as { lines?: [number, number] }).lines = [1, 2];
    const repaired = repairScene(reply, spec) as { steps: Array<{ lines?: [number, number] }> };
    expect(repaired.steps[0]!.lines).toEqual([10, 20]);
    expect(repaired.steps[1]!.lines).toEqual([30, 42]);
    expect(repaired.steps[2]!.lines).toBeUndefined();
  });

  it("lowercases and trims the kind", () => {
    const spec = makeSpec();
    const reply = replyWith(
      [{ id: "door", module: "front" }, { id: "list", module: "routes" }],
      [
        { station: "door", file: "src/index.ts" },
        { station: "list", file: "src/routes.ts" },
        { station: "door", file: "src/index.ts" },
        { station: "list", file: "src/routes.ts" },
        { station: "door", file: "src/index.ts" },
      ],
    );
    const repaired = repairScene(reply, spec) as { stations: Array<{ kind: string }> };
    expect(repaired.stations.every((entry) => entry.kind === "entry")).toBe(true);
  });
});
