export const GITHUB_TIMEOUT_MESSAGE = "GitHub did not respond. Try again.";
export const GITHUB_RATE_MESSAGE = "GitHub is limiting requests right now. Try again in a minute.";
export const GITHUB_UNAVAILABLE_MESSAGE = "GitHub is not answering right now. Try again in a minute.";

export function githubStatusMessage(status: number): string | null {
  if (status === 403 || status === 429) return GITHUB_RATE_MESSAGE;
  if (status >= 500) return GITHUB_UNAVAILABLE_MESSAGE;
  return null;
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
}

export async function withGithubTimeout<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  timer.unref?.();
  let timedOut = false;
  const guard = new Promise<never>((_resolve, reject) => {
    controller.signal.addEventListener(
      "abort",
      () => {
        timedOut = true;
        reject(new Error(GITHUB_TIMEOUT_MESSAGE));
      },
      { once: true },
    );
  });
  try {
    return await Promise.race([run(controller.signal), guard]);
  } catch (error) {
    if (timedOut || isTimeout(error)) throw new Error(GITHUB_TIMEOUT_MESSAGE);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
