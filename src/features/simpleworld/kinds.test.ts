import { describe, expect, it } from "vitest";
import { SIMPLE_KINDS } from "@/contracts";
import { FALLBACK_COLOR, kindIconPath, kindLook } from "./kinds";

const EXPECTED: Record<string, string> = {
  person: "#8fb8de",
  entry: "#9fcca0",
  router: "#e8c88f",
  checker: "#e3a9a2",
  worker: "#8fcfc4",
  helper: "#b9add9",
  storage: "#9db4c8",
  package: "#d4a373",
  answer: "#c5d86d",
};

describe("kindLook", () => {
  it("gives every listed kind a word, color and figure", () => {
    for (const kind of SIMPLE_KINDS) {
      const look = kindLook(kind);
      expect(look.word.length, `${kind} word`).toBeGreaterThan(0);
      expect(look.color, `${kind} color`).toBe(EXPECTED[kind]);
      expect(look.figure, `${kind} figure`).toBe(kind);
      expect(look.word.trim().split(/\s+/)).toHaveLength(1);
    }
  });

  it("gives an unknown kind the plain-cube fallback", () => {
    const look = kindLook("gibberish");
    expect(look.kind).toBe("part");
    expect(look.word).toBe("Part");
    expect(look.color).toBe(FALLBACK_COLOR);
    expect(look.figure).toBe("part");
    expect(kindLook("worker").figure).not.toBe("part");
  });

  it("gives every figure at least one icon path", () => {
    for (const figure of ["person", "entry", "router", "checker", "worker", "helper", "storage", "package", "answer", "part"] as const) {
      expect(kindIconPath(figure).length, figure).toBeGreaterThan(0);
    }
  });

  it("gives every kind a non-empty icon", () => {
    for (const kind of SIMPLE_KINDS) {
      const paths = kindIconPath(kindLook(kind).figure);
      expect(paths.length, kind).toBeGreaterThan(0);
      for (const path of paths) expect(path.trim().length, kind).toBeGreaterThan(0);
    }
  });

  it("calls package Library", () => {
    expect(kindLook("package").word).toBe("Library");
  });

  it("draws every icon across the full box", () => {
    for (const kind of SIMPLE_KINDS) {
      const paths = kindIconPath(kindLook(kind).figure);
      const nums = paths.flatMap((path) => [...path.matchAll(/-?\d*\.?\d+/g)].map((match) => Number(match[0])));
      expect(Math.min(...nums), `${kind} low`).toBeLessThanOrEqual(2);
      expect(Math.max(...nums), `${kind} high`).toBeGreaterThanOrEqual(14);
    }
  });
});
