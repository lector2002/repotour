import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadTarball, resolveHead } from "./index";

const realFetch = globalThis.fetch;

function respond(status: number): ReturnType<typeof vi.fn> {
  return vi.fn(() =>
    Promise.resolve(
      new Response(status === 204 ? "" : "body", {
        status,
        headers: { "Content-Type": "text/plain" },
      }),
    ),
  );
}

afterEach(() => {
  globalThis.fetch = realFetch;
  vi.restoreAllMocks();
});

describe("resolveHead", () => {
  it("keeps the 404 message for a missing or private repo", async () => {
    const fetchMock = respond(404);
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    await expect(resolveHead("owner", "repo")).rejects.toThrow("Repo not found or private");
  });

  it("maps 403 and 429 to the rate limit message", async () => {
    for (const status of [403, 429]) {
      const fetchMock = respond(status);
      globalThis.fetch = fetchMock as unknown as typeof fetch;
      await expect(resolveHead("owner", "repo")).rejects.toThrow(
        "GitHub is limiting requests right now. Try again in a minute.",
      );
    }
  });

  it("maps 5xx to the unavailable message", async () => {
    const fetchMock = respond(502);
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    await expect(resolveHead("owner", "repo")).rejects.toThrow(
      "GitHub is not answering right now. Try again in a minute.",
    );
  });
});

describe("downloadTarball", () => {
  it("maps 403 to the rate limit message", async () => {
    const fetchMock = respond(403);
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    await expect(downloadTarball("owner", "repo", "abc")).rejects.toThrow(
      "GitHub is limiting requests right now. Try again in a minute.",
    );
  });

  it("maps 500 to the unavailable message", async () => {
    const fetchMock = respond(500);
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    await expect(downloadTarball("owner", "repo", "abc")).rejects.toThrow(
      "GitHub is not answering right now. Try again in a minute.",
    );
  });

  it("maps 429 to the rate limit message", async () => {
    const fetchMock = respond(429);
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    await expect(downloadTarball("owner", "repo", "abc")).rejects.toThrow(
      "GitHub is limiting requests right now. Try again in a minute.",
    );
  });
});
