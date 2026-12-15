import { describe, expect, it } from "vitest";
import { parseSource } from "./source";

describe("parseSource", () => {
  it("accepts a github owner and repo", () => {
    expect(parseSource("expressjs", "express")).toEqual({ kind: "github", owner: "expressjs", repo: "express" });
  });

  it("maps local/self to the local source", () => {
    expect(parseSource("local", "self")).toEqual({ kind: "local", name: "self" });
  });

  it("rejects any other local name", () => {
    expect(parseSource("local", "other")).toBeNull();
  });

  it("rejects missing, empty, or unsafe segments", () => {
    expect(parseSource(null, "express")).toBeNull();
    expect(parseSource("expressjs", null)).toBeNull();
    expect(parseSource("", "")).toBeNull();
    expect(parseSource("../etc", "passwd")).toBeNull();
    expect(parseSource("owner", "repo name")).toBeNull();
    expect(parseSource("owner", "..")).toBeNull();
  });
});
