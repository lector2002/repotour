import { describe, expect, it } from "vitest";
import { GITHUB_TIMEOUT_MESSAGE, withGithubTimeout } from "./net";

describe("withGithubTimeout", () => {
  it("passes an abort signal to the fetch", async () => {
    const signal = await withGithubTimeout(1000, async (given) => given);
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal.aborted).toBe(false);
  });

  it("turns a timeout into the GitHub message", async () => {
    await expect(
      withGithubTimeout(5, () =>
        new Promise((_resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("unreachable")), 5000);
          timer.unref?.();
        }),
      ),
    ).rejects.toThrow(GITHUB_TIMEOUT_MESSAGE);
  });

  it("keeps other errors intact", async () => {
    await expect(withGithubTimeout(1000, async () => Promise.reject(new Error("Repo not found or private")))).rejects.toThrow(
      "Repo not found or private",
    );
  });
});
