import { describe, expect, it } from "vitest";
import type { SourceFile, TourSpec, VideoScriptReply } from "@/contracts";
import { buildVideoPrompt, fallbackVideoScript, fitWhy, parseCachedVideoScript, repairLabel, repairVideoScript } from "./script";

function captions(text: string) {
  return { beginner: text, developer: text, expert: text };
}

function makeFile(path: string, lines: number): SourceFile {
  const content = Array.from({ length: lines }, (_, index) => `line ${index + 1}`).join("\n");
  return { path, lang: "ts", content, lines, size: content.length, score: 1 };
}

function makeSpec(files: SourceFile[], extra: Partial<TourSpec> = {}): TourSpec {
  return {
    version: 1,
    meta: { source: "github", owner: "acme", repo: "widgets", sha: "abc123", branch: "main", fileCount: files.length, totalFiles: files.length, fetchedAt: 0 },
    overview: "A tiny server that answers requests. It has tests.",
    modules: [
      { id: "router", name: "Router", description: "Matches incoming requests. Picks a handler.", files: [files[0]?.path ?? "src/router.ts"] },
      { id: "core", name: "Core", description: "Runs the app. Owns the loop.", files: [files[1]?.path ?? "src/core.ts"] },
      { id: "tests-suite", name: "Tests", description: "Tests for everything.", files: [files[2]?.path ?? "src/router.test.ts"] },
      { id: "examples-docs", name: "Examples & docs", description: "Examples.", files: [] },
    ],
    moduleEdges: [],
    flows: [
      {
        id: "request",
        title: "A web request",
        summary: "Request handling.",
        steps: [
          { moduleId: "router", file: files[0]?.path ?? "src/router.ts", note: "Request arrives." },
          { moduleId: "core", file: files[1]?.path ?? "src/core.ts", note: "Handler runs." },
        ],
      },
    ],
    steps: [
      {
        id: "step-router",
        title: "Router matches a request",
        moduleId: "router",
        file: files[0]?.path ?? "src/router.ts",
        lines: [1, 30],
        narration: captions("The router looks at the web address and picks who answers."),
      },
      {
        id: "step-core",
        title: "Core runs the handler",
        moduleId: "core",
        file: files[1]?.path ?? "src/core.ts",
        lines: [1, 30],
        narration: captions("The handler writes the reply."),
      },
    ],
    files: [],
    ...extra,
  };
}

describe("repairVideoScript", () => {
  const files = [makeFile("src/router.ts", 60), makeFile("src/core.ts", 60), makeFile("src/router.test.ts", 60)];
  const spec = makeSpec(files);

  function reply(overrides: Partial<VideoScriptReply> = {}): VideoScriptReply {
    return {
      tagline: captions("A toolkit developers use to answer visitors."),
      story: {
        actor: "A visitor",
        actorIcon: "person",
        input: "asks for a web page",
        output: "gets the page back",
        caption: captions("Developers use Express to answer visitors."),
      },
      parts: [
        { moduleId: "router", label: "Router", icon: "route", caption: captions("Matches each web address to one handler.") },
        { moduleId: "core", label: "Core", icon: "gear", caption: captions("Runs the app.") },
        { moduleId: "ghost", label: "Ghost", icon: "box", caption: captions("Unknown module.") },
        { moduleId: "tests-suite", label: "Tests", icon: "terminal", caption: captions("Test suite.") },
        { moduleId: "examples-docs", label: "Examples", icon: "doc", caption: captions("Examples.") },
      ],
      flow: {
        subject: "the visitor's request",
        stops: [
          { moduleId: "router", caption: captions("The request arrives.") },
          { moduleId: "core", caption: captions("The handler replies.") },
          { moduleId: "ghost", caption: captions("Ghost stop.") },
        ],
      },
      steps: [
        {
          file: "src/router.ts",
          lines: [5, 80],
          title: "The router picks a handler for each web address",
          focusLine: 7,
          callout: "picks the code to run for the address",
          caption: captions("Match the web address."),
        },
        { file: "nope/missing.ts", lines: [1, 4], title: "Missing", focusLine: 2, callout: "missing", caption: captions("Nothing.") },
        { file: "src/core.ts", lines: [2, 4], title: "The handler replies", focusLine: 2, callout: "sends the reply", caption: captions("The handler writes the reply.") },
        { file: "src/core.ts", lines: [2, 4], title: "Duplicate range", focusLine: 2, callout: "duplicate", caption: captions("Duplicate.") },
      ],
      startHere: [
        { file: "src/router.ts", why: "The front door of the server." },
        { file: "nope/missing.ts", why: "Not in the repo." },
      ],
      ...overrides,
    };
  }

  it("drops unknown and tests modules and keeps at most 5 parts", () => {
    const repaired = repairVideoScript(reply(), spec, files);
    expect(repaired.parts.map((part) => part.moduleId)).toEqual(["router", "core"]);

    const modules = Array.from({ length: 7 }, (_, index) => ({
      id: `m${index}`,
      name: `Module ${index}`,
      description: "Does a thing.",
      files: [`src/m${index}.ts`],
    }));
    const manySpec = makeSpec(files, { modules, flows: [] });
    const many = repairVideoScript(
      reply({
        parts: modules.map((module) => ({
          moduleId: module.id,
          label: module.name,
          icon: "box" as const,
          caption: captions("Does a thing."),
        })),
        flow: null,
        steps: [],
      }),
      manySpec,
      files,
    );
    expect(many.parts).toHaveLength(5);
  });

  it("keeps the parts on the main flow first when more than 5 are offered", () => {
    const modules = Array.from({ length: 7 }, (_, index) => ({
      id: `m${index}`,
      name: `Module ${index}`,
      description: "Does a thing.",
      files: [`src/m${index}.ts`],
    }));
    const manySpec = makeSpec(files, { modules, flows: [] });
    const parts = modules.map((module) => ({
      moduleId: module.id,
      label: module.name,
      icon: "box" as const,
      caption: captions("Does a thing."),
    }));
    const many = repairVideoScript(
      reply({
        parts,
        flow: {
          subject: "the visitor's request",
          stops: [
            { moduleId: "m6", caption: captions("Sixth.") },
            { moduleId: "m5", caption: captions("Fifth.") },
          ],
        },
        steps: [],
      }),
      manySpec,
      files,
    );
    expect(many.parts.slice(0, 2).map((part) => part.moduleId)).toEqual(["m6", "m5"]);
    expect(many.parts).toHaveLength(5);
  });

  it("repairs the story: cuts words and falls back when it is missing", () => {
    const long = repairVideoScript(
      reply({
        story: {
          actor: "A visitor from another city",
          actorIcon: "phone",
          input: "asks for a web page from the server",
          output: "gets the page back very quickly",
          caption: captions("Developers use Express to answer visitors."),
        },
      }),
      spec,
      files,
    );
    expect(long.story.actor.split(" ")).toHaveLength(3);
    expect(long.story.input.split(" ")).toHaveLength(6);
    expect(long.story.output.split(" ")).toHaveLength(6);
    expect(long.story.actorIcon).toBe("phone");

    const empty = repairVideoScript(
      reply({
        story: {
          actor: "",
          actorIcon: "phone",
          input: "",
          output: "",
          caption: captions("A caption."),
        },
      }),
      spec,
      files,
    );
    expect(empty.story.actor).toBe("Someone");
    expect(empty.story.input).toBe("uses it");
    expect(empty.story.output).toBe("gets a result");

    const missing = repairVideoScript(
      reply({ story: undefined as unknown as VideoScriptReply["story"] }),
      spec,
      files,
    );
    expect(missing.story.actor).toBe("Someone");
    expect(missing.story.actorIcon).toBe("person");
  });

  it("clamps focusLine into the step's lines and cuts callout to 5 words", () => {
    const repaired = repairVideoScript(
      reply({
        steps: [
          {
            file: "src/core.ts",
            lines: [2, 6],
            title: "The handler replies",
            focusLine: 99,
            callout: "sends the page back to the visitor quickly",
            caption: captions("The handler writes the reply."),
          },
          {
            file: "src/router.ts",
            lines: [5, 9],
            title: "The router picks",
            focusLine: 1,
            callout: "picks the code to run",
            caption: captions("Match the web address."),
          },
        ],
      }),
      spec,
      files,
    );
    expect(repaired.steps[0]?.focusLine).toBe(6);
    expect(repaired.steps[0]?.callout.split(" ")).toHaveLength(5);
    expect(repaired.steps[1]?.focusLine).toBe(5);
  });

  it("cuts captions to 15 words", () => {
    const long = Array.from({ length: 25 }, (_, index) => `word${index}`).join(" ");
    const repaired = repairVideoScript(
      reply({
        parts: [{ moduleId: "router", label: "Router", icon: "route", caption: captions(long) }],
        flow: null,
        steps: [],
      }),
      spec,
      files,
    );
    expect(repaired.parts[0]?.caption.beginner.split(" ")).toHaveLength(15);
  });

  it("keeps a 4-word label whole and falls back to the module name over 4 words", () => {
    const repaired = repairVideoScript(
      reply({
        parts: [
          { moduleId: "router", label: "Reads what was asked", icon: "route", caption: captions("ok") },
          { moduleId: "core", label: "Runs all the app code", icon: "gear", caption: captions("ok") },
        ],
        flow: null,
        steps: [],
      }),
      spec,
      files,
    );
    expect(repaired.parts[0]?.label).toBe("Reads what was asked");
    expect(repaired.parts[1]?.label).toBe("Core");
    expect(repairLabel("Reads what was", "Router", "router")).toBe("Reads what was");
    expect(repairLabel("Reads what was asked here", "Router", "router")).toBe("Router");
    expect(repairLabel("", "Router", "router")).toBe("Router");
  });

  it("asks in the prompt for the actor who meets the result, not the developer", () => {
    const prompt = buildVideoPrompt(spec, files);
    expect(prompt).toContain("the person who meets the result day to day");
    expect(prompt).toContain('"A visitor" for a web framework');
    expect(prompt).toContain('"You" for a search tool');
    expect(prompt).toContain("never the developer who builds with the project");
    expect(prompt).toContain("label: 1 to 3 plain words, a complete phrase");
  });

  it("asks in the prompt to skip caching and bookkeeping parts", () => {
    const prompt = buildVideoPrompt(spec, files);
    expect(prompt).toContain("things a newcomer can picture in the story");
    expect(prompt).toContain("caching, ETags, freshness checks, performance tweaks, internal bookkeeping and error plumbing");
    expect(prompt).toContain("unless they are what the project is for");
  });

  it("drops flow stops that are not kept parts and nulls the flow under 2 stops", () => {
    const repaired = repairVideoScript(reply(), spec, files);
    expect(repaired.flow?.stops.map((stop) => stop.moduleId)).toEqual(["router", "core"]);

    const lonely = repairVideoScript(
      reply({
        flow: { subject: "a web request", stops: [{ moduleId: "router", caption: captions("Alone.") }] },
      }),
      spec,
      files,
    );
    expect(lonely.flow).toBeNull();
  });

  it("drops unknown files and exact duplicate ranges, and makes every step 4 to 8 lines", () => {
    const repaired = repairVideoScript(reply(), spec, files);
    expect(repaired.steps).toHaveLength(2);
    expect(repaired.steps[0]?.file).toBe("src/router.ts");
    expect(repaired.steps[0]?.lines).toEqual([5, 12]);
    expect(repaired.steps[1]?.file).toBe("src/core.ts");
    expect(repaired.steps[1]?.lines).toEqual([2, 5]);
    for (const step of repaired.steps) {
      const span = step.lines[1] - step.lines[0] + 1;
      expect(span).toBeGreaterThanOrEqual(4);
      expect(span).toBeLessThanOrEqual(8);
    }
  });

  it("extends a short range forward then backward inside the file", () => {
    const short = repairVideoScript(
      reply({ steps: [{ file: "src/core.ts", lines: [1, 2], title: "Short", focusLine: 1, callout: "short", caption: captions("Short.") }] }),
      spec,
      files,
    );
    expect(short.steps[0]?.lines).toEqual([1, 4]);

    const nearEnd = repairVideoScript(
      reply({ steps: [{ file: "src/core.ts", lines: [59, 60], title: "End", focusLine: 60, callout: "end", caption: captions("End.") }] }),
      spec,
      files,
    );
    expect(nearEnd.steps[0]?.lines).toEqual([57, 60]);
  });

  it("cuts the step title to 6 words", () => {
    const repaired = repairVideoScript(reply(), spec, files);
    expect(repaired.steps[0]?.title.split(" ")).toHaveLength(6);
  });

  it("fills an empty depth caption from another depth", () => {
    const repaired = repairVideoScript(
      reply({
        steps: [
          {
            file: "src/core.ts",
            lines: [2, 6],
            title: "The handler replies",
            focusLine: 2,
            callout: "sends the reply",
            caption: { beginner: "", developer: "", expert: "The handler writes the reply." },
          },
        ],
      }),
      spec,
      files,
    );
    expect(repaired.steps[0]?.caption.beginner).toBe("The handler writes the reply.");
  });

  it("drops startHere files that are not in the repo and fills up to 3 from steps", () => {
    const repaired = repairVideoScript(reply(), spec, files);
    expect(repaired.startHere.map((entry) => entry.file)).toEqual(["src/router.ts", "src/core.ts"]);
  });

  it("prefers code files in startHere and lets a Readme be only the third entry", () => {
    const readme = makeFile("README.md", 20);
    const withReadme = [readme, ...files];
    const repaired = repairVideoScript(
      reply({
        startHere: [
          { file: "README.md", why: "The overview." },
          { file: "src/router.ts", why: "The front door." },
          { file: "src/core.ts", why: "Runs the handler." },
        ],
      }),
      spec,
      withReadme,
    );
    expect(repaired.startHere.map((entry) => entry.file)).toEqual(["src/router.ts", "src/core.ts", "README.md"]);

    const onlyReadmeFirst = repairVideoScript(
      reply({
        startHere: [
          { file: "README.md", why: "The overview." },
          { file: "src/router.ts", why: "The front door." },
        ],
      }),
      spec,
      withReadme,
    );
    expect(onlyReadmeFirst.startHere.map((entry) => entry.file)).toEqual(["src/router.ts", "src/core.ts", "README.md"]);
  });
});

describe("fitWhy", () => {
  it("keeps a complete phrase whole, even past 8 words, when it fits the 40 px line", () => {
    const phrase = "The tiny Hello World example shows the whole flow";
    expect(fitWhy(phrase)).toBe(phrase);
  });

  it("cuts by width into one line ending in an ellipsis only when it does not fit", () => {
    const long = "The tiny Hello World example shows the whole request and response flow from the very first line to the last";
    const fitted = fitWhy(long);
    expect(fitted.endsWith("…")).toBe(true);
    expect(fitted.length).toBeLessThan(long.length);
    expect(fitted).not.toContain("  ");
    expect(long.startsWith(fitted.slice(0, -1))).toBe(true);
  });
});

describe("fallbackVideoScript", () => {
  it("builds a version 5 script from an express-like spec", () => {
    const files = [makeFile("src/router.ts", 60), makeFile("src/core.ts", 60), makeFile("src/router.test.ts", 60)];
    const spec = makeSpec(files);
    const script = fallbackVideoScript(spec, files);

    expect(script.version).toBe(5);
    expect(script.source).toBe("fallback");
    expect(script.story.actor).toBe("Someone");
    expect(script.story.actorIcon).toBe("person");
    expect(script.story.input).toBe("uses it");
    expect(script.story.output).toBe("gets a result");
    expect(script.story.caption.beginner).toBe(script.tagline.beginner);
    expect(script.parts.map((part) => part.moduleId)).toEqual(["router", "core"]);
    expect(script.parts[0]?.caption.beginner).toBe("Matches incoming requests.");
    expect(script.flow?.subject).toBe("A web request");
    expect(script.flow?.stops.map((stop) => stop.moduleId)).toEqual(["router", "core"]);
    expect(script.steps).toHaveLength(2);
    for (const step of script.steps) {
      const span = step.lines[1] - step.lines[0] + 1;
      expect(span).toBeGreaterThanOrEqual(4);
      expect(span).toBeLessThanOrEqual(8);
      expect(step.focusLine).toBeGreaterThanOrEqual(step.lines[0]);
      expect(step.focusLine).toBeLessThanOrEqual(step.lines[1]);
      expect(step.callout.split(" ").length).toBeLessThanOrEqual(5);
    }
    expect(script.startHere[0]?.file).toBe("src/router.ts");
  });

  it("gives a valid script with flow null for a one-file repo without flows", () => {
    const file = makeFile("README", 1);
    const spec: TourSpec = {
      version: 1,
      meta: { source: "github", owner: "octocat", repo: "Hello-World", sha: "abc123", branch: "main", fileCount: 1, totalFiles: 1, fetchedAt: 0 },
      overview: "Hello World.",
      modules: [{ id: "main", name: "Main", description: "One file. Says hello.", files: ["README"] }],
      moduleEdges: [],
      flows: [],
      steps: [
        {
          id: "step-readme",
          title: "Read the README",
          moduleId: "main",
          file: "README",
          lines: [1, 1],
          narration: captions("This file says hello."),
        },
      ],
      files: [],
    };
    const script = fallbackVideoScript(spec, [file]);

    expect(script.flow).toBeNull();
    expect(script.parts).toHaveLength(1);
    expect(script.parts[0]?.caption.beginner).toBe("One file.");
    expect(script.steps).toHaveLength(1);
    expect(script.steps[0]?.lines).toEqual([1, 1]);
    expect(script.startHere).toHaveLength(1);
  });
});

describe("parseCachedVideoScript", () => {
  it("ignores version 1, 2 and 3 caches and reuses version 4 caches, which have the same shape", () => {
    const v1 = {
      version: 1,
      source: "nexus",
      tagline: captions("A tiny server."),
      parts: [{ moduleId: "router", label: "Router", icon: "route", caption: captions("Router.") }],
      flow: null,
      steps: [{ stepId: "step-router", lines: [1, 4], caption: captions("Router.") }],
      startHere: [{ file: "src/router.ts", why: "Start here." }],
    };
    expect(parseCachedVideoScript(v1)).toBeNull();

    const v2 = {
      version: 2,
      source: "nexus",
      tagline: captions("A tiny server."),
      parts: [{ moduleId: "router", label: "Router", icon: "route", caption: captions("Router.") }],
      flow: null,
      steps: [{ file: "src/router.ts", lines: [1, 4], title: "The router", caption: captions("Router.") }],
      startHere: [{ file: "src/router.ts", why: "Start here." }],
    };
    expect(parseCachedVideoScript(v2)).toBeNull();

    const v4Base = {
      source: "nexus",
      tagline: captions("A toolkit developers use."),
      story: {
        actor: "A visitor",
        actorIcon: "person",
        input: "asks for a page",
        output: "gets the page back",
        caption: captions("Developers use it to answer visitors."),
      },
      parts: [{ moduleId: "router", label: "Router", icon: "route", caption: captions("Router.") }],
      flow: null,
      steps: [
        {
          file: "src/router.ts",
          lines: [1, 4],
          title: "The router",
          focusLine: 2,
          callout: "picks the code to run",
          caption: captions("Router."),
        },
      ],
      startHere: [{ file: "src/router.ts", why: "Start here." }],
    };
    expect(parseCachedVideoScript({ ...v4Base, version: 3 })).toBeNull();
    expect(parseCachedVideoScript({ ...v4Base, version: 4 })).not.toBeNull();
    expect(parseCachedVideoScript({ ...v4Base, version: 5 })).not.toBeNull();
  });
});
