import { describe, expect, it } from "vitest";
import { parseRepoInput } from "./repoRef";

describe("parseRepoInput", () => {
  it("accepts full https URLs", () => {
    expect(parseRepoInput("https://github.com/expressjs/express")).toEqual({
      owner: "expressjs",
      repo: "express",
    });
  });

  it("accepts scheme-less github.com URLs", () => {
    expect(parseRepoInput("github.com/pallets/flask")).toEqual({ owner: "pallets", repo: "flask" });
  });

  it("accepts owner/repo shorthand", () => {
    expect(parseRepoInput("psf/requests")).toEqual({ owner: "psf", repo: "requests" });
  });

  it("trims whitespace and trailing slashes", () => {
    expect(parseRepoInput("  https://github.com/sindresorhus/ky/  ")).toEqual({
      owner: "sindresorhus",
      repo: "ky",
    });
  });

  it("strips a .git suffix", () => {
    expect(parseRepoInput("https://github.com/owner/repo.git")).toEqual({
      owner: "owner",
      repo: "repo",
    });
  });

  it("ignores /tree/ deep links", () => {
    expect(parseRepoInput("https://github.com/owner/repo/tree/main/src/app")).toEqual({
      owner: "owner",
      repo: "repo",
    });
  });

  it("ignores query strings and fragments", () => {
    expect(parseRepoInput("github.com/owner/repo?tab=readme#install")).toEqual({
      owner: "owner",
      repo: "repo",
    });
  });

  it("accepts dotted and dashed names", () => {
    expect(parseRepoInput("owner-1/repo.name_2")).toEqual({ owner: "owner-1", repo: "repo.name_2" });
  });

  it("accepts scp-style SSH URLs", () => {
    expect(parseRepoInput("git@github.com:owner/repo.git")).toEqual({ owner: "owner", repo: "repo" });
    expect(parseRepoInput("git@github.com:expressjs/express")).toEqual({ owner: "expressjs", repo: "express" });
  });

  it("accepts ssh:// clone URLs", () => {
    expect(parseRepoInput("ssh://git@github.com/owner/repo.git")).toEqual({ owner: "owner", repo: "repo" });
    expect(parseRepoInput("ssh://git@github.com/pallets/flask")).toEqual({ owner: "pallets", repo: "flask" });
  });

  it("rejects SSH URLs on other hosts", () => {
    expect(parseRepoInput("git@gitlab.com:owner/repo.git")).toBeNull();
    expect(parseRepoInput("ssh://git@gitlab.com/owner/repo.git")).toBeNull();
  });

  it("rejects an scp-style URL without a repo segment", () => {
    expect(parseRepoInput("git@github.com:owner")).toBeNull();
  });

  it("rejects empty input", () => {
    expect(parseRepoInput("")).toBeNull();
    expect(parseRepoInput("   ")).toBeNull();
  });

  it("rejects a single segment", () => {
    expect(parseRepoInput("express")).toBeNull();
    expect(parseRepoInput("github.com/express")).toBeNull();
  });

  it("rejects other hosts", () => {
    expect(parseRepoInput("https://gitlab.com/owner/repo")).toBeNull();
  });

  it("rejects unsafe characters", () => {
    expect(parseRepoInput("owner/re po")).toBeNull();
    expect(parseRepoInput("owner/..")).toBeNull();
    expect(parseRepoInput("../etc")).toBeNull();
    expect(parseRepoInput("owner/repo%2f")).toBeNull();
  });
});
