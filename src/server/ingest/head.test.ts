import { describe, expect, it } from "vitest";
import { RepoAccessError, parseHeadAdvertisement } from "./head";

function pkt(line: string): string {
  const length = (line.length + 4).toString(16).padStart(4, "0");
  return `${length}${line}`;
}

describe("parseHeadAdvertisement", () => {
  it("extracts sha and symref branch from the first ref line", () => {
    const body =
      pkt("# service=git-upload-pack\n") +
      "0000" +
      pkt("43fca52d28a422c8be48fd489cbd4f2d6152bab6 HEAD\u0000multi_ack symref=HEAD:refs/heads/master agent=git/github\n") +
      pkt("2fd3d1f33651c27c6d8f6c5b0a9a3f2e6d1c0b9a refs/heads/master\n") +
      "0000";
    expect(parseHeadAdvertisement(body)).toEqual({ sha: "43fca52d28a422c8be48fd489cbd4f2d6152bab6", branch: "master" });
  });

  it("handles advertisements without a service header", () => {
    const body = pkt("76dfda3dbbe33933fa68700320ad889a3b97aa6a HEAD\u0000symref=HEAD:refs/heads/main\n") + "0000";
    expect(parseHeadAdvertisement(body)).toEqual({ sha: "76dfda3dbbe33933fa68700320ad889a3b97aa6a", branch: "main" });
  });

  it("falls back to HEAD when no symref capability is present", () => {
    const body = pkt("0123456789012345678901234567890123456789 HEAD\u0000some other caps\n");
    expect(parseHeadAdvertisement(body)).toEqual({ sha: "0123456789012345678901234567890123456789", branch: "HEAD" });
  });

  it("returns null on malformed input", () => {
    expect(parseHeadAdvertisement("")).toBeNull();
    expect(parseHeadAdvertisement("zzzznope")).toBeNull();
    expect(parseHeadAdvertisement(pkt("not a ref line\n"))).toBeNull();
  });
});

describe("RepoAccessError", () => {
  it("uses the documented message", () => {
    const error = new RepoAccessError("owner", "repo");
    expect(error.message).toBe("Repo not found or private");
    expect(error.name).toBe("RepoAccessError");
  });
});
