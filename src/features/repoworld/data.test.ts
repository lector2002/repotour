import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { SourceFile, TourSpec } from "@/contracts";
import { CODE, FIXED, LAYERS } from "./express";
import { buildWorldData, findKey, followsFlow, REPO_PATH, resolveFind } from "./data";
import { DEFAULT_CHAIN, PRESETS } from "./express";
import { simulate } from "./simulate";

describe("followsFlow", () => {
  const flow = { id: "f", title: "F", summary: "", steps: ["a", "b", "c", "a"].map((file) => ({ moduleId: "m", file, note: "" })) };
  it("accepts files in the flow's order with steps between them", () => {
    expect(followsFlow(["a", "c"], flow)).toBe(true);
  });
  it("rejects files in another order", () => {
    expect(followsFlow(["c", "b"], flow)).toBe(false);
  });
});

describe("resolveFind", () => {
  it("returns the 1-based line of the first match with context", () => {
    const files = new Map([["a.js", "one\ntwo\nthree target\nfour"]]);
    const snippet = resolveFind(files, { file: "a.js", find: "target" })!;
    expect(snippet.line).toBe(3);
    expect(snippet.lines[snippet.line - snippet.start]).toContain("target");
  });

  it("returns null when the text is not in the file", () => {
    expect(resolveFind(new Map([["a.js", "x"]]), { file: "a.js", find: "y" })).toBeNull();
    expect(resolveFind(new Map(), { file: "b.js", find: "y" })).toBeNull();
  });
});

const dir = join(process.cwd(), "cache", "expressjs__express", "43fca52d28a422c8be48fd489cbd4f2d6152bab6");
const cached = existsSync(join(dir, "tour.json"));

describe.skipIf(!cached)("the Express world against the real analysis", () => {
  const spec = cached ? (JSON.parse(readFileSync(join(dir, "tour.json"), "utf8")) as TourSpec) : null;
  const files = cached ? (JSON.parse(readFileSync(join(dir, "files.json"), "utf8")) as { files: SourceFile[] }).files : [];

  it("finds every code place the mockup shows in the real files", () => {
    const data = buildWorldData(spec!, files);
    const finds = [...Object.values(CODE), ...[...Object.values(FIXED), ...Object.values(LAYERS)].flatMap((s) => (s.code ? [s.code] : []))];
    for (const find of finds) {
      const snippet = data.snippets[findKey(find)];
      expect(snippet, find.find).toBeDefined();
      expect(snippet!.lines[snippet!.line - snippet!.start]).toContain(find.find);
    }
  });

  it("finds the code place of every tick of every preset", () => {
    const data = buildWorldData(spec!, files);
    for (const preset of PRESETS) {
      for (const tick of simulate([...DEFAULT_CHAIN, "errorHandler", "notFound"], preset.id)) {
        if (tick.code) expect(data.snippets[findKey(tick.code)], tick.say).toBeDefined();
      }
    }
  });

  it("keeps the Express stations in the order of the analysis flow for a conditional GET", () => {
    const data = buildWorldData(spec!, files);
    expect(data.orderFlow).toBe("Conditional GET with ETag and freshness");
    const visited = simulate(DEFAULT_CHAIN, "normal").map((tick) => tick.at).filter((at) => REPO_PATH.includes(at));
    expect([...new Set(visited)]).toEqual(REPO_PATH);
  });

  it("takes the notes of app.handle, res.send, the ETag and req.fresh from the analysis flows", () => {
    const data = buildWorldData(spec!, files);
    expect(data.stations.handle!.note).toMatch(/app\.handle/);
    expect(data.stations.send!.note).toMatch(/res\.send/);
    expect(data.stations.fresh!.note).toMatch(/req\.fresh/);
    expect(data.stations.etag!.note).toMatch(/createETagGenerator/);
    expect(data.stations.handle!.module).toBe("Application Core");
  });
});
