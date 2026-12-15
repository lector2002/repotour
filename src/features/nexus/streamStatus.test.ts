import { describe, expect, it } from "vitest";
import { EVENT_SOURCE_CLOSED, nextStatusOnStreamError } from "./streamStatus";

const CONNECTING = 0;
const OPEN = 1;

describe("nextStatusOnStreamError", () => {
  it("reconnects while the stream is not closed", () => {
    expect(nextStatusOnStreamError(CONNECTING, "running")).toBe("reconnecting");
    expect(nextStatusOnStreamError(OPEN, "running")).toBe("reconnecting");
    expect(nextStatusOnStreamError(CONNECTING, "idle")).toBe("reconnecting");
  });

  it("turns a closed stream into an error", () => {
    expect(nextStatusOnStreamError(EVENT_SOURCE_CLOSED, "running")).toBe("error");
    expect(nextStatusOnStreamError(EVENT_SOURCE_CLOSED, "reconnecting")).toBe("error");
  });

  it("keeps a settled run settled", () => {
    expect(nextStatusOnStreamError(EVENT_SOURCE_CLOSED, "done")).toBe("done");
    expect(nextStatusOnStreamError(CONNECTING, "done")).toBe("done");
    expect(nextStatusOnStreamError(EVENT_SOURCE_CLOSED, "error")).toBe("error");
  });
});
