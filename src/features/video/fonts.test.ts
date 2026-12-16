import { describe, expect, it } from "vitest";
import { fontStack } from "./fonts";

describe("fontStack", () => {
  it("returns the fallback for an empty variable", () => {
    expect(fontStack("", "ui-sans-serif, sans-serif")).toBe("ui-sans-serif, sans-serif");
    expect(fontStack("   ", "ui-monospace, monospace")).toBe("ui-monospace, monospace");
  });

  it("keeps the resolved family and appends the fallback", () => {
    expect(fontStack("'Instrument Sans'", "ui-sans-serif, sans-serif")).toBe('"Instrument Sans", ui-sans-serif, sans-serif');
  });

  it("drops nested var() indirections it cannot resolve", () => {
    expect(fontStack("var(--font-inter), system-ui", "sans-serif")).toBe("system-ui, sans-serif");
  });

  it("quotes families with spaces and passes single words through", () => {
    expect(fontStack("Instrument Sans, Inter", "sans-serif")).toBe('"Instrument Sans", Inter, sans-serif');
  });
});
