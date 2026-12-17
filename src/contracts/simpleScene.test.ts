import { describe, expect, it } from "vitest";
import { isPlainSentence, simpleSceneRecordSchema, simpleSceneReplySchema, simpleSceneSchema, type SimpleScene } from "./simpleScene";
import { toJsonSchema } from "./jsonSchema";

function station(id: string, name = "Front door", kind = "entry") {
  return { id, name, sentence: "Takes the request first.", kind, module: "core" };
}

function makeScene(): SimpleScene {
  return {
    title: "A tiny picture of Express",
    ball: "your page request",
    stations: [station("you", "You", "person"), station("route-list", "Route list", "router"), station("answer", "Page builder", "answer")],
    steps: [
      { station: "you", say: "You ask the server for a page.", carrying: "a page request", file: "index.js", state: [{ name: "Address", value: "/users/1" }] },
      { station: "route-list", say: "The route list picks where it goes.", carrying: "a matching route", file: "lib/express.js", state: [{ name: "Address", value: "/users/1" }] },
      { station: "answer", say: "The answer goes back out the door.", carrying: "the finished page", file: "lib/express.js", state: [{ name: "Status", value: "200" }] },
      { station: "route-list", say: "The list checks one more rule.", carrying: "a checked route", file: "lib/express.js", state: [{ name: "Status", value: "200" }] },
      { station: "you", say: "The page reaches you at last.", carrying: "your finished page", file: "index.js", state: [{ name: "Status", value: "200" }] },
    ],
  };
}

describe("isPlainSentence", () => {
  it("passes plain sentences", () => {
    expect(isPlainSentence("Express checks who you are before it shows the page.")).toBe(true);
    expect(isPlainSentence("FastAPI turns your function into a web page.")).toBe(true);
    expect(isPlainSentence("Node.js runs the server.")).toBe(true);
  });

  it("rejects code names, brackets, underscores and dotted calls", () => {
    expect(isPlainSentence("It calls res.send to answer.")).toBe(false);
    expect(isPlainSentence("It calls handle() first.")).toBe(false);
    expect(isPlainSentence("It waits for nextTick.")).toBe(false);
    expect(isPlainSentence("It reads my_var here.")).toBe(false);
    expect(isPlainSentence("It loads index.js now.")).toBe(false);
    expect(isPlainSentence("It runs app.handle right away.")).toBe(false);
    expect(isPlainSentence("It uses a[b] lookup.")).toBe(false);
    expect(isPlainSentence("It maps a -> b.")).toBe(false);
    expect(isPlainSentence("It calls fs::read.")).toBe(false);
  });
});

describe("simpleSceneSchema", () => {
  it("accepts a valid scene", () => {
    expect(simpleSceneSchema.safeParse(makeScene()).success).toBe(true);
  });

  it("rejects 7 stations", () => {
    const scene = makeScene();
    scene.stations = Array.from({ length: 7 }, (_, index) => station(`part-${index}`));
    expect(simpleSceneSchema.safeParse(scene).success).toBe(false);
  });

  it("rejects 4 and 8 steps", () => {
    const four = makeScene();
    four.steps = four.steps.slice(0, 4);
    expect(simpleSceneSchema.safeParse(four).success).toBe(false);
    const eight = makeScene();
    const pattern = ["front-door", "route-list", "answer"];
    eight.steps = Array.from({ length: 8 }, (_, index) => ({
      station: pattern[index % pattern.length]!,
      say: "The ball moves on to the next part.",
      carrying: "a page request",
      file: "index.js",
      state: [{ name: "Status", value: "200" }],
    }));
    expect(simpleSceneSchema.safeParse(eight).success).toBe(false);
  });

  it("rejects an unknown station id and duplicate ids", () => {
    const unknown = makeScene();
    unknown.steps[1]!.station = "nowhere";
    expect(simpleSceneSchema.safeParse(unknown).success).toBe(false);
    const duplicate = makeScene();
    duplicate.stations.push(station("you", "You", "person"));
    expect(simpleSceneSchema.safeParse(duplicate).success).toBe(false);
  });

  it("rejects the same station twice in a row", () => {
    const scene = makeScene();
    scene.steps[1]!.station = "you";
    expect(simpleSceneSchema.safeParse(scene).success).toBe(false);
  });

  it("rejects a scene whose first step is not at the person station", () => {
    const scene = makeScene();
    scene.steps[0]!.station = "route-list";
    expect(simpleSceneSchema.safeParse(scene).success).toBe(false);
  });

  it("rejects a scene whose first station is not a person", () => {
    const scene = makeScene();
    scene.stations[0]!.kind = "entry";
    expect(simpleSceneSchema.safeParse(scene).success).toBe(false);
    const reordered = makeScene();
    reordered.stations = [reordered.stations[1]!, reordered.stations[0]!, reordered.stations[2]!];
    reordered.steps[0]!.station = "route-list";
    expect(simpleSceneSchema.safeParse(reordered).success).toBe(false);
  });

  it("rejects a say with code names", () => {
    for (const say of ["It calls res.send to answer.", "It calls handle() first.", "It waits for nextTick.", "It reads my_var here."]) {
      const scene = makeScene();
      scene.steps[0]!.say = say;
      expect(simpleSceneSchema.safeParse(scene).success, say).toBe(false);
    }
  });

  it("turns the reply schema into a JSON schema", () => {
    expect(() => toJsonSchema(simpleSceneReplySchema)).not.toThrow();
  });

  it("replaces shape with kind", () => {
    const scene = makeScene();
    expect(simpleSceneSchema.safeParse(scene).success).toBe(true);
    const shaped = { ...makeScene(), stations: scene.stations.map((entry) => { const { kind, ...rest } = entry; return { ...rest, shape: "box" }; }) };
    expect(simpleSceneSchema.safeParse(shaped).success).toBe(false);
  });

  it("rejects vague station names in the reply schema", () => {
    for (const name of ["App core", "Shared helpers", "Request details", "The utils box", "Common manager"]) {
      const scene = makeScene();
      scene.stations[0]!.name = name;
      const parsed = simpleSceneReplySchema.safeParse(scene);
      expect(parsed.success, name).toBe(false);
      if (!parsed.success) expect(parsed.error.issues[0]!.message).toContain("clearer name");
    }
  });

  it("accepts clear station names in the reply schema", () => {
    for (const name of ["Front door", "Login check", "Page builder", "Route list"]) {
      const scene = makeScene();
      scene.stations[0]!.name = name;
      expect(simpleSceneReplySchema.safeParse(scene).success, name).toBe(true);
    }
  });

  it("uses record version 3 and rejects version 2", () => {
    const base = makeScene();
    const record = {
      version: 3,
      owner: "expressjs",
      repo: "express",
      sha: "abc",
      scene: base,
      model: "test-model",
      ms: 1000,
      attempts: 1,
      generatedAt: 0,
    };
    expect(simpleSceneRecordSchema.safeParse(record).success).toBe(true);
    expect(simpleSceneRecordSchema.safeParse({ ...record, version: 2 }).success).toBe(false);
  });

  it("checks state pair limits", () => {
    const empty = makeScene();
    empty.steps[0]!.state = [];
    expect(simpleSceneSchema.safeParse(empty).success).toBe(false);
    const four = makeScene();
    four.steps[0]!.state = Array.from({ length: 4 }, (_, index) => ({ name: `Field ${index + 1}`, value: "some value" }));
    expect(simpleSceneSchema.safeParse(four).success).toBe(true);
    const five = makeScene();
    five.steps[0]!.state = Array.from({ length: 5 }, (_, index) => ({ name: `Field ${index + 1}`, value: "some value" }));
    expect(simpleSceneSchema.safeParse(five).success).toBe(false);
    const longName = makeScene();
    longName.steps[0]!.state = [{ name: "One two three four", value: "200" }];
    expect(simpleSceneSchema.safeParse(longName).success).toBe(false);
    const longValue = makeScene();
    longValue.steps[0]!.state = [{ name: "Status", value: "one two three four five six seven eight nine" }];
    expect(simpleSceneSchema.safeParse(longValue).success).toBe(false);
    const replyEmpty = { ...makeScene(), steps: makeScene().steps.map((step) => ({ ...step, state: [] })) };
    expect(simpleSceneReplySchema.safeParse(replyEmpty).success).toBe(true);
    const replySeven = { ...makeScene(), steps: makeScene().steps.map((step) => ({ ...step, state: Array.from({ length: 7 }, (_, index) => ({ name: `Field ${index + 1}`, value: "200" })) })) };
    expect(simpleSceneReplySchema.safeParse(replySeven).success).toBe(false);
  });
});
