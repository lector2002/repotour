import { describe, expect, it } from "vitest";
import { isPlainSentence, simpleSceneReplySchema, simpleSceneSchema, type SimpleScene } from "./simpleScene";
import { toJsonSchema } from "./jsonSchema";

function station(id: string) {
  return { id, name: "Front door", sentence: "Takes the request first.", shape: "box" as const, module: "core" };
}

function makeScene(): SimpleScene {
  return {
    title: "A tiny picture of Express",
    ball: "your page request",
    stations: [station("front-door"), station("route-list"), station("answer")],
    steps: [
      { station: "front-door", say: "Your request knocks at the front door.", carrying: "a page request", file: "index.js" },
      { station: "route-list", say: "The route list picks where it goes.", carrying: "a matching route", file: "lib/express.js" },
      { station: "answer", say: "The answer goes back out the door.", carrying: "the finished page", file: "lib/express.js" },
      { station: "route-list", say: "The list checks one more rule.", carrying: "a checked route", file: "lib/express.js" },
      { station: "front-door", say: "The page reaches you at last.", carrying: "your finished page", file: "index.js" },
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
    }));
    expect(simpleSceneSchema.safeParse(eight).success).toBe(false);
  });

  it("rejects an unknown station id and duplicate ids", () => {
    const unknown = makeScene();
    unknown.steps[1]!.station = "nowhere";
    expect(simpleSceneSchema.safeParse(unknown).success).toBe(false);
    const duplicate = makeScene();
    duplicate.stations.push(station("front-door"));
    expect(simpleSceneSchema.safeParse(duplicate).success).toBe(false);
  });

  it("rejects the same station twice in a row", () => {
    const scene = makeScene();
    scene.steps[1]!.station = "front-door";
    expect(simpleSceneSchema.safeParse(scene).success).toBe(false);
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
});
