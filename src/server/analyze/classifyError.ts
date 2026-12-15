import type { AnalysisErrorKind } from "@/contracts";
import { NexusApiError, friendlyApiMessage } from "@/server/nexus/client";
import {
  GITHUB_RATE_MESSAGE,
  GITHUB_TIMEOUT_MESSAGE,
  GITHUB_UNAVAILABLE_MESSAGE,
} from "@/server/ingest/net";
import { RepoAccessError } from "@/server/ingest/head";

export const EMPTY_REPO_MESSAGE = "This repo has no source files RepoTour can read.";
export const TOO_LARGE_MESSAGE = "Repository archive is larger than 60 MB";

const GITHUB_MESSAGES = new Set([GITHUB_RATE_MESSAGE, GITHUB_TIMEOUT_MESSAGE, GITHUB_UNAVAILABLE_MESSAGE]);

export type ClassifiedError = { kind: AnalysisErrorKind; message: string };

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function classifyAnalysisError(error: unknown): ClassifiedError {
  const raw = messageOf(error);
  const message = raw || "Analysis failed. Try again.";

  if (error instanceof NexusApiError) {
    const friendly = friendlyApiMessage(error);
    if (error.status === 429 || error.code === "usage_limit_reached") return { kind: "cap", message: friendly };
    if (error.status === 0) return { kind: "network", message: friendly };
    return { kind: "other", message: friendly };
  }
  if (error instanceof RepoAccessError || message === "Repo not found or private") {
    return { kind: "not-found", message };
  }
  if (message === TOO_LARGE_MESSAGE || message === "Local source is larger than 60 MB") {
    return { kind: "too-large", message };
  }
  if (message === EMPTY_REPO_MESSAGE) return { kind: "empty", message };
  if (GITHUB_MESSAGES.has(message)) return { kind: "github", message };

  return { kind: "other", message };
}
