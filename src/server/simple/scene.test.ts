import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { TourSpec } from "@/contracts";
import { latestTourSha, readTour } from "@/server/analyze/store";
import { callJson } from "@/server/nexus/client";
import { buildScenePrompt, generateSimpleScene, repairScene } from "./scene";

vi.mock("@/server/nexus/client", () => ({ callJson: vi.fn() }));

let tempRoot = "";
vi.mock("@/server/ingest", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/ingest")>();
  return {
    ...actual,
    cacheDir: (owner: string, repo: string, sha: string) =>
      owner === "acme" ? join(tempRoot, `${owner}__${repo}`, sha) : actual.cacheDir(owner, repo, sha),
  };
});

vi.mock("@/server/analyze/store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/analyze/store")>();
  const synthetic = (owner: string, repo: string) => owner === "acme" && repo === "widgets";
  return {
    ...actual,
    latestTourSha: async (owner: string, repo: string) => (synthetic(owner, repo) ? "abc123" : actual.latestTourSha(owner, repo)),
    readTour: async (owner: string, repo: string, sha: string) =>
      synthetic(owner, repo) ? makeSpec() : actual.readTour(owner, repo, sha),
  };
});

const mockedCallJson = vi.mocked(callJson);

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

function validReply(moduleId: string, file: string, firstKind = "person") {
  const names = ["You", "Front door", "Page builder"];
  const kinds = [firstKind, "entry", "answer"];
  const ids = ["you", "door", "page"];
  return {
    title: "A tiny picture",
    ball: "a page request",
    stations: ids.map((id, index) => ({
      id,
      name: names[index]!,
      sentence: "Does its part of the request.",
      kind: kinds[index]!,
      module: moduleId,
    })),
    steps: [
      { station: "you", say: "You ask for a page.", carrying: "a page request", file },
      { station: "door", say: "The door takes the request.", carrying: "a page request", file },
      { station: "page", say: "The builder makes the page.", carrying: "the page", file },
      { station: "door", say: "The door sends the page out.", carrying: "the page", file },
      { station: "you", say: "You see the finished page.", carrying: "the page", file },
    ],
  };
}

describe("generateSimpleScene", () => {
  beforeAll(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), "repotour-simple-scene-"));
  });

  afterAll(async () => {
    await rm(tempRoot, { recursive: true, force: true });
  });

  beforeEach(() => {
    mockedCallJson.mockReset();
  });

  it("asks once more when the first answer breaks the strict rules and counts attempts", async () => {
    const bad = validReply("front", "src/index.ts", "entry");
    const good = validReply("front", "src/index.ts", "person");
    let call = 0;
    mockedCallJson.mockImplementation(async (input) => {
      call += 1;
      input.onEvent?.({ id: "1", stage: "video", label: "Simple scene", status: "done", model: "test-model", provider: "TestProvider", ms: 100, startedAt: 0, recorded: false });
      if (call === 1) {
        expect(input.user).not.toContain("The previous answer broke these rules");
        return bad as never;
      }
      expect(input.user).toContain("The previous answer broke these rules");
      expect(input.user).toContain("person");
      return good as never;
    });
    const record = await generateSimpleScene("acme", "widgets");
    expect(mockedCallJson).toHaveBeenCalledTimes(2);
    expect(record.attempts).toBe(2);
    expect(record.ms).toBe(200);
    expect(record.model).toBe("test-model");
    expect(record.provider).toBe("TestProvider");
    expect(record.scene.stations[0]!.kind).toBe("person");
  });

  it("throws when the second answer still breaks the rules", async () => {
    const bad = validReply("front", "src/index.ts", "entry");
    mockedCallJson.mockImplementation(async (input) => {
      input.onEvent?.({ id: "1", stage: "video", label: "Simple scene", status: "done", model: "test-model", ms: 100, startedAt: 0, recorded: false });
      return bad as never;
    });
    await expect(generateSimpleScene("acme", "widgets")).rejects.toThrow(/not valid after repair/);
    expect(mockedCallJson).toHaveBeenCalledTimes(2);
  });
});
