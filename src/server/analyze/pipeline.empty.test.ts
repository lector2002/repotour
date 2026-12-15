import { beforeEach, describe, expect, it, vi } from "vitest";
import type { JobMessage } from "./jobs";

const ingestRepo = vi.fn();
const summarizeFiles = vi.fn();

vi.mock("@/server/ingest", async () => {
  const actual = await vi.importActual<typeof import("@/server/ingest")>("@/server/ingest");
  return { ...actual, ingestRepo: (...args: unknown[]) => ingestRepo(...args), ingestLocal: vi.fn() };
});

vi.mock("./fileSummaries", () => ({
  summarizeFiles: (...args: unknown[]) => summarizeFiles(...args),
}));

const { startAnalysis } = await import("./pipeline");

const emptyIngest = () => ({
  meta: {
    source: "github" as const,
    owner: "owner",
    repo: "empty",
    sha: "abc123",
    branch: "main",
    fileCount: 0,
    totalFiles: 0,
    fetchedAt: 1,
  },
  files: [],
  edges: [],
  cached: false,
});

beforeEach(() => {
  ingestRepo.mockReset();
  summarizeFiles.mockReset();
});

describe("startAnalysis with an empty repo", () => {
  it("fails the job before any Nexus call with the empty-repo message", async () => {
    ingestRepo.mockResolvedValue(emptyIngest());

    const job = startAnalysis({ kind: "github", owner: "owner", repo: "empty" });
    const seen: JobMessage[] = [];
    job.subscribe((message) => seen.push(message));

    await vi.waitFor(() => {
      if (job.status !== "error") throw new Error("job not settled yet");
    });

    expect(seen.at(-1)).toEqual({
      type: "error",
      message: "This repo has no source files RepoTour can read.",
      kind: "empty",
    });
    expect(summarizeFiles).not.toHaveBeenCalled();
  });
});
