import { describe, expect, it } from "vitest";
import { extractSymbols } from "./symbols";

const lines = (symbols: ReturnType<typeof extractSymbols>) => symbols.map((symbol) => `${symbol.kind}:${symbol.name}@${symbol.line}-${symbol.endLine}`);

describe("extractSymbols", () => {
  it("finds TypeScript functions, classes, and exported consts", () => {
    const code = [
      'import { x } from "./x";',
      "",
      "export function alpha(a: number) {",
      "  return a;",
      "}",
      "",
      "export class Beta {",
      "  run() {}",
      "}",
      "",
      "export const gamma = 1;",
      "export const delta = async () => 2;",
      "interface Shape { a: number }",
    ].join("\n");
    expect(lines(extractSymbols(code, "src/a.ts"))).toEqual([
      "function:alpha@3-6",
      "class:Beta@7-10",
      "const:gamma@11-11",
      "function:delta@12-12",
      "type:Shape@13-13",
    ]);
  });

  it("does not treat indented methods as top-level", () => {
    const code = ["export class A {", "  method() {}", "  other = () => 1;", "}", "export function b() {}"].join("\n");
    const names = extractSymbols(code, "a.ts").map((symbol) => symbol.name);
    expect(names).toEqual(["A", "b"]);
  });

  it("finds Python defs and classes", () => {
    const code = ["import os", "", "def first():", "    pass", "", "class Second:", "    def method(self):", "        pass", "", "async def third():", "    pass"].join("\n");
    expect(lines(extractSymbols(code, "pkg/mod.py"))).toEqual([
      "function:first@3-5",
      "class:Second@6-9",
      "function:third@10-11",
    ]);
  });

  it("finds Go funcs and types", () => {
    const code = ["package main", "", "func main() {", "}", "", "func (s *Server) handle() {}", "", "type Server struct {", "}", "", "type Handler interface {", "}"].join("\n");
    expect(lines(extractSymbols(code, "main.go"))).toEqual([
      "function:main@3-5",
      "function:handle@6-7",
      "struct:Server@8-10",
      "type:Handler@11-12",
    ]);
  });

  it("finds Rust fn, struct, and impl blocks", () => {
    const code = ["pub fn run() {}", "", "pub struct Parser {", "}", "", "impl Parser {", "    fn new() -> Self { Self {} }", "}", "", "pub trait Encode {}", ""].join("\n");
    expect(lines(extractSymbols(code, "src/lib.rs"))).toEqual([
      "function:run@1-2",
      "struct:Parser@3-5",
      "impl:Parser@6-9",
      "trait:Encode@10-10",
    ]);
  });

  it("caps endLine at 80 lines below the definition", () => {
    const code = ["export function big() {", ...Array.from({ length: 200 }, () => "  doThing();"), "}"].join("\n");
    const [symbol] = extractSymbols(code, "big.ts");
    expect(symbol?.line).toBe(1);
    expect(symbol?.endLine).toBe(81);
  });

  it("returns nothing for unsupported languages", () => {
    expect(extractSymbols("SELECT 1;", "query.sql")).toEqual([]);
  });
});
