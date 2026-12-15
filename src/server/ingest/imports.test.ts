import { describe, expect, it } from "vitest";
import { buildImportGraph } from "./imports";
import { extractJsSpecs, extractPyImports, extractGoSpecs, extractRustMods, extractRubySpecs, goModulePath } from "./specs";

function graph(paths: string[], contents: Record<string, string>, goMod?: string) {
  return buildImportGraph({ paths, content: new Map(Object.entries(contents)), goMod });
}

describe("JS/TS spec extraction", () => {
  it("finds static imports, exports, requires, and dynamic imports", () => {
    const code = [
      'import a from "./a";',
      'import { b } from "../b";',
      'import "./side-effect";',
      'export * from "./c";',
      'export { d } from "./d";',
      'const e = require("./e");',
      'const f = await import("./f");',
    ].join("\n");
    expect(extractJsSpecs(code)).toEqual(["./a", "../b", "./side-effect", "./c", "./d", "./e", "./f"]);
  });
});

describe("JS import resolution", () => {
  it("resolves relative imports across extensions and index files", () => {
    const edges = graph(
      ["src/index.ts", "src/util/format.ts", "src/components/index.tsx", "src/cjs.js"],
      {
        "src/index.ts": 'import { format } from "./util/format";\nimport { Button } from "./components";',
        "src/util/format.ts": "export function format() {}",
        "src/components/index.tsx": "export const Button = () => null;",
        "src/cjs.js": 'const x = require("./index.ts");',
      },
    );
    expect(edges).toContainEqual({ from: "src/index.ts", to: "src/util/format.ts" });
    expect(edges).toContainEqual({ from: "src/index.ts", to: "src/components/index.tsx" });
    expect(edges).toContainEqual({ from: "src/cjs.js", to: "src/index.ts" });
  });

  it("resolves the @/ alias from tsconfig paths", () => {
    const edges = graph(
      ["src/index.ts", "src/lib/x.ts", "tsconfig.json"],
      {
        "tsconfig.json": '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
        "src/index.ts": 'import { x } from "@/lib/x";',
        "src/lib/x.ts": "export const x = 1;",
      },
    );
    expect(edges).toEqual([{ from: "src/index.ts", to: "src/lib/x.ts" }]);
  });

  it("ignores bare package imports and missing targets", () => {
    const edges = graph(["src/index.ts"], { "src/index.ts": 'import React from "react";\nimport { gone } from "./gone";' });
    expect(edges).toEqual([]);
  });

  it("drops self edges and duplicates", () => {
    const edges = graph(["src/a.ts"], { "src/a.ts": 'import "./a";\nimport "./a";' });
    expect(edges).toEqual([]);
  });
});

describe("Python import resolution", () => {
  it("resolves relative imports", () => {
    const entries = extractPyImports("from .utils import helper\nfrom ..core import base\n");
    expect(entries).toEqual([
      { module: "utils", dots: 1, names: ["helper"] },
      { module: "core", dots: 2, names: ["base"] },
    ]);
    const edges = graph(
      ["pkg/app.py", "pkg/utils.py", "core/base.py"],
      { "pkg/app.py": "from .utils import helper\nfrom ..core import base", "pkg/utils.py": "def helper(): pass", "core/base.py": "class Base: pass" },
    );
    expect(edges).toContainEqual({ from: "pkg/app.py", to: "pkg/utils.py" });
    expect(edges).toContainEqual({ from: "pkg/app.py", to: "core/base.py" });
  });

  it("resolves package-absolute imports and __init__.py", () => {
    const edges = graph(
      ["src/requests/api.py", "src/requests/__init__.py", "src/requests/utils.py"],
      {
        "src/requests/api.py": "import requests.utils\nfrom requests import models\n",
        "src/requests/__init__.py": "from .api import get\n",
        "src/requests/utils.py": "def x(): pass",
      },
    );
    expect(edges).toContainEqual({ from: "src/requests/api.py", to: "src/requests/utils.py" });
    expect(edges).toContainEqual({ from: "src/requests/__init__.py", to: "src/requests/api.py" });
  });

  it("resolves package-absolute imports through a src/ layout", () => {
    const edges = graph(
      ["src/requests/api.py", "src/requests/utils.py"],
      { "src/requests/api.py": "import requests.utils\n", "src/requests/utils.py": "" },
    );
    expect(edges).toContainEqual({ from: "src/requests/api.py", to: "src/requests/utils.py" });
  });

  it("resolves imported names inside a module", () => {
    const edges = graph(
      ["app.py", "pkg/__init__.py", "pkg/models.py"],
      { "app.py": "from pkg import models\n", "pkg/__init__.py": "", "pkg/models.py": "" },
    );
    expect(edges).toContainEqual({ from: "app.py", to: "pkg/models.py" });
  });
});

describe("Go import resolution", () => {
  it("reads the module path from go.mod", () => {
    expect(goModulePath("module github.com/gin-gonic/gin\n\ngo 1.21\n")).toBe("github.com/gin-gonic/gin");
  });

  it("extracts single and block imports", () => {
    const code = 'package main\n\nimport "fmt"\n\nimport (\n  "net/http"\n  m "github.com/x/y"\n)\n';
    expect(extractGoSpecs(code)).toEqual(["net/http", "github.com/x/y", "fmt"]);
  });

  it("resolves in-module imports to a file in the target package", () => {
    const edges = graph(
      ["cmd/server/main.go", "internal/router/router.go", "internal/router/handlers.go"],
      {
        "cmd/server/main.go": 'package main\n\nimport "example.com/app/internal/router"\n',
        "internal/router/router.go": "package router\n",
        "internal/router/handlers.go": "package router\n",
      },
      "module example.com/app\n",
    );
    expect(edges).toContainEqual({ from: "cmd/server/main.go", to: "internal/router/router.go" });
  });

  it("ignores third-party modules", () => {
    const edges = graph(["main.go"], { "main.go": 'package main\nimport "github.com/other/lib"\n' }, "module example.com/app\n");
    expect(edges).toEqual([]);
  });
});

describe("Ruby and Rust", () => {
  it("resolves require_relative", () => {
    const specs = extractRubySpecs("require_relative 'lib/helper'\n");
    expect(specs).toEqual(["lib/helper"]);
    const edges = graph(["app.rb", "lib/helper.rb"], { "app.rb": "require_relative 'lib/helper'\n", "lib/helper.rb": "" });
    expect(edges).toEqual([{ from: "app.rb", to: "lib/helper.rb" }]);
  });

  it("resolves Rust mod declarations", () => {
    const mods = extractRustMods("mod parser;\npub mod lexer;\nmod inline { }\n");
    expect(mods).toEqual(["parser", "lexer"]);
    const edges = graph(["src/main.rs", "src/parser.rs", "src/lexer/mod.rs"], {
      "src/main.rs": "mod parser;\nmod lexer;\n",
      "src/parser.rs": "",
      "src/lexer/mod.rs": "",
    });
    expect(edges).toContainEqual({ from: "src/main.rs", to: "src/parser.rs" });
    expect(edges).toContainEqual({ from: "src/main.rs", to: "src/lexer/mod.rs" });
  });

  it("resolves nested Rust modules from a module file", () => {
    const edges = graph(["src/parser.rs", "src/parser/expr.rs"], {
      "src/parser.rs": "mod expr;\n",
      "src/parser/expr.rs": "",
    });
    expect(edges).toEqual([{ from: "src/parser.rs", to: "src/parser/expr.rs" }]);
  });
});

describe("edge integrity", () => {
  it("only returns edges between files in the set", () => {
    const paths = ["a.ts", "b.ts"];
    const edges = graph(paths, { "a.ts": 'import "./b";\nimport "./missing";', "b.ts": "" });
    for (const edge of edges) {
      expect(paths).toContain(edge.from);
      expect(paths).toContain(edge.to);
    }
    expect(edges).toEqual([{ from: "a.ts", to: "b.ts" }]);
  });
});
