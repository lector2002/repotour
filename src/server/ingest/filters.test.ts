import { describe, expect, it } from "vitest";
import {
  MAX_FILE_BYTES,
  MAX_MARKDOWN_FILES,
  capMarkdown,
  hasNulByte,
  isLockfile,
  isMinifiedContent,
  isVendoredPath,
  skipReason,
} from "./filters";
import { languageForPath } from "./languages";

const text = (value: string) => new TextEncoder().encode(value);

describe("skipReason", () => {
  it("keeps ordinary source files", () => {
    expect(skipReason("src/index.ts", "export const a = 1;\n", text("export const a = 1;\n"))).toBeNull();
  });

  it("skips vendored directories at any depth", () => {
    expect(isVendoredPath("node_modules/react/index.js")).toBe(true);
    expect(isVendoredPath("packages/app/node_modules/x/y.js")).toBe(true);
    expect(isVendoredPath("vendor/github.com/pkg/errors/errors.go")).toBe(true);
    expect(isVendoredPath("src/generated/schema.ts")).toBe(true);
    expect(isVendoredPath("build/output.js")).toBe(true);
    expect(isVendoredPath("src/app/page.tsx")).toBe(false);
  });

  it("skips lockfiles", () => {
    expect(isLockfile("package-lock.json")).toBe(true);
    expect(isLockfile("web/yarn.lock")).toBe(true);
    expect(isLockfile("go.sum")).toBe(true);
    expect(isLockfile("uv.lock")).toBe(true);
    expect(isLockfile("Cargo.lock")).toBe(true);
    expect(skipReason("package-lock.json", "{}", text("{}"))).toBe("lockfile");
  });

  it("skips binaries by extension", () => {
    expect(skipReason("logo.png", "", text(""))).toBe("binary");
    expect(skipReason("font.woff2", "", text(""))).toBe("binary");
    expect(skipReason("app.zip", "", text(""))).toBe("binary");
    expect(skipReason("bundle.js.map", "", text(""))).toBe("map");
  });

  it("skips files with a NUL byte in the first 8 KB", () => {
    expect(hasNulByte(text("abc\u0000def"))).toBe(true);
    const late = `${"a".repeat(9000)}\u0000`;
    expect(hasNulByte(text(late))).toBe(false);
    expect(skipReason("weird.ts", "abc\u0000def", text("abc\u0000def"))).toBe("binary");
  });

  it("skips files larger than 200 KB", () => {
    const big = "a".repeat(MAX_FILE_BYTES + 1);
    expect(skipReason("big.ts", big, text(big))).toBe("large");
  });

  it("skips minified files", () => {
    expect(skipReason("lib.min.js", "var a=1;", text("var a=1;"))).toBe("minified");
    const minified = `var a=${"1,".repeat(2000)}1;`;
    expect(isMinifiedContent(minified)).toBe(true);
    expect(skipReason("bundle.js", minified, text(minified))).toBe("minified");
  });

  it("skips files without a known language", () => {
    expect(skipReason("notes.xyz", "hello", text("hello"))).toBe("no-language");
    expect(skipReason("LICENSE", "MIT", text("MIT"))).toBe("no-language");
  });

  it("skips dotenv files for local ingest only", () => {
    expect(skipReason(".env", "X=1", text("X=1"))).toBe("no-language");
    expect(skipReason(".env.local", "X=1", text("X=1"), { local: true })).toBe("secret");
  });

  it("skips local-only working directories", () => {
    expect(isVendoredPath("output/card.html", { local: true })).toBe(true);
    expect(isVendoredPath("cache/express__express/sha/files.json", { local: true })).toBe(true);
    expect(isVendoredPath(".droid-tasks/02-ingest.md", { local: true })).toBe(true);
    expect(isVendoredPath("src/server/ingest/cache.ts", { local: true })).toBe(false);
  });
});

describe("capMarkdown", () => {
  it("keeps every file when markdown count is under the cap", () => {
    const files = [{ path: "README.md" }, { path: "src/index.ts" }];
    expect(capMarkdown(files)).toHaveLength(2);
  });

  it("keeps the top markdown by priority and drops the rest", () => {
    const files = [{ path: "README.md" }, ...Array.from({ length: 12 }, (_, i) => ({ path: `docs/page-${i}.md` })), { path: "src/index.ts" }];
    const kept = capMarkdown(files);
    const markdown = kept.filter((file) => file.path.endsWith(".md"));
    expect(markdown).toHaveLength(MAX_MARKDOWN_FILES);
    expect(markdown.some((file) => file.path === "README.md")).toBe(true);
    expect(kept.some((file) => file.path === "src/index.ts")).toBe(true);
  });
});

describe("languageForPath", () => {
  it("maps extensions to shiki ids", () => {
    expect(languageForPath("src/app/page.tsx")).toBe("tsx");
    expect(languageForPath("src/index.ts")).toBe("typescript");
    expect(languageForPath("main.py")).toBe("python");
    expect(languageForPath("cmd/main.go")).toBe("go");
    expect(languageForPath("lib.rs")).toBe("rust");
    expect(languageForPath("README.md")).toBe("markdown");
    expect(languageForPath("Dockerfile")).toBe("docker");
    expect(languageForPath("Makefile")).toBe("make");
    expect(languageForPath("script.sh")).toBe("shellscript");
  });

  it("returns null for unknown extensions", () => {
    expect(languageForPath("file.xyz")).toBeNull();
    expect(languageForPath("LICENSE")).toBeNull();
  });
});
