import { describe, expect, it } from "vitest";
import { NexusApiError } from "@/server/nexus/client";
import { GITHUB_RATE_MESSAGE, GITHUB_TIMEOUT_MESSAGE, GITHUB_UNAVAILABLE_MESSAGE } from "@/server/ingest/net";
import { RepoAccessError } from "@/server/ingest/head";
import { classifyAnalysisError, EMPTY_REPO_MESSAGE, TOO_LARGE_MESSAGE } from "./classifyError";

describe("classifyAnalysisError", () => {
  it("marks a Nexus 429 or usage limit as cap", () => {
    expect(classifyAnalysisError(new NexusApiError(429, "rate_limited", "slow down", 90))).toEqual({
      kind: "cap",
      message: "Nexus usage limit reached. Try again in 1 min.",
    });
    expect(classifyAnalysisError(new NexusApiError(402, "usage_limit_reached", "limit hit", null))).toEqual({
      kind: "cap",
      message: "Nexus usage limit reached. Try again later.",
    });
  });

  it("marks Nexus status 0 as network", () => {
    expect(classifyAnalysisError(new NexusApiError(0, "connection", "Could not reach Nexus.", null))).toEqual({
      kind: "network",
      message: "Could not reach Nexus. Check the connection and try again.",
    });
  });

  it("marks RepoAccessError as not-found", () => {
    expect(classifyAnalysisError(new RepoAccessError("owner", "repo"))).toEqual({
      kind: "not-found",
      message: "Repo not found or private",
    });
    expect(classifyAnalysisError(new Error("Repo not found or private")).kind).toBe("not-found");
  });

  it("marks the 60 MB message as too-large", () => {
    expect(classifyAnalysisError(new Error(TOO_LARGE_MESSAGE))).toEqual({
      kind: "too-large",
      message: TOO_LARGE_MESSAGE,
    });
  });

  it("marks the empty repo message as empty", () => {
    expect(classifyAnalysisError(new Error(EMPTY_REPO_MESSAGE))).toEqual({
      kind: "empty",
      message: EMPTY_REPO_MESSAGE,
    });
  });

  it("maps GitHub limiting, unavailable and timeout messages to github", () => {
    expect(classifyAnalysisError(new Error(GITHUB_RATE_MESSAGE)).kind).toBe("github");
    expect(classifyAnalysisError(new Error(GITHUB_UNAVAILABLE_MESSAGE)).kind).toBe("github");
    expect(classifyAnalysisError(new Error(GITHUB_TIMEOUT_MESSAGE)).kind).toBe("github");
  });

  it("leaves everything else as other", () => {
    expect(classifyAnalysisError(new Error("Something broke"))).toEqual({
      kind: "other",
      message: "Something broke",
    });
    expect(classifyAnalysisError(new NexusApiError(500, "server", "Nexus error 500", null)).kind).toBe("other");
    expect(classifyAnalysisError("a string failure")).toEqual({
      kind: "other",
      message: "a string failure",
    });
  });
});
