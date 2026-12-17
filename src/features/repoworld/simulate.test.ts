import { describe, expect, it } from "vitest";
import { DEFAULT_CHAIN, PRESETS } from "./express";
import { layerId, simulate, summarize, weakEtag } from "./simulate";
import type { LayerKind } from "./types";

const last = (chain: LayerKind[], preset: Parameters<typeof simulate>[1]) => simulate(chain, preset).at(-1)!;

describe("simulate", () => {
  it("answers 200 with the user page for a normal GET", () => {
    const end = last(DEFAULT_CHAIN, "normal");
    expect(end.res.statusCode).toBe(200);
    expect(end.res.body).toBe("Viewing user tj");
    expect(end.req.params).toEqual({ id: "0" });
  });

  it("goes in through app, app.handle and the router, and out through res.send, the ETag and req.fresh", () => {
    const stops = simulate(DEFAULT_CHAIN, "normal").map((tick) => tick.at);
    expect(stops.slice(0, 4)).toEqual(["house", "app", "handle", "router"]);
    expect(stops.slice(-4)).toEqual(["send", "etag", "fresh", "house"]);
  });

  it("falls through to finalhandler with 404 when no route matches", () => {
    const ticks = simulate(DEFAULT_CHAIN, "notFound");
    expect(ticks.at(-1)!.res.statusCode).toBe(404);
    expect(ticks.at(-1)!.res.body).toBe("Cannot GET /pets");
    expect(ticks.map((tick) => tick.at)).toContain("final");
    expect(ticks.map((tick) => tick.at)).not.toContain("send");
  });

  it("skips every normal middleware after next(err)", () => {
    const chain: LayerKind[] = ["fauxAuth", "getUser", "editUser", "notFound"];
    const ticks = simulate(chain, "error");
    const afterError = ticks.slice(ticks.findIndex((tick) => tick.phase === "error"));
    const layerTicks = afterError.filter((tick) => tick.at.startsWith("layer-"));
    expect(layerTicks.length).toBeGreaterThan(0);
    expect(layerTicks.every((tick) => tick.skipped)).toBe(true);
    expect(ticks.at(-1)!.res.statusCode).toBe(500);
  });

  it("lets an error handler take over from finalhandler", () => {
    const ticks = simulate([...DEFAULT_CHAIN, "errorHandler"], "error");
    expect(ticks.map((tick) => tick.at)).not.toContain("final");
    expect(summarize(ticks).ran).toContain(layerId("errorHandler", 3));
    expect(ticks.at(-1)!.res.statusCode).toBe(500);
  });

  it("changes the answer when the 404 page is moved above the routes", () => {
    const before = last(["fauxAuth", "getUser", "notFound"], "normal");
    const after = last(["notFound", "fauxAuth", "getUser"], "normal");
    expect(before.res.statusCode).toBe(200);
    expect(after.res.statusCode).toBe(404);
  });

  it("answers 304 with no body when the browser already has the same ETag", () => {
    const end = last(DEFAULT_CHAIN, "repeat");
    expect(end.res.statusCode).toBe(304);
    expect(end.res.body).toBeNull();
    expect(end.req.fresh).toBe(true);
  });

  it("refuses to let tj edit ciaran's page", () => {
    const ticks = simulate(DEFAULT_CHAIN, "notYou");
    expect(ticks.some((tick) => tick.say.includes("Unauthorized"))).toBe(true);
    expect(ticks.at(-1)!.res.statusCode).toBe(500);
  });

  it("breaks the edit route with a TypeError when the faux login is removed", () => {
    const ticks = simulate(["editUser"], "notYou");
    expect(ticks.some((tick) => tick.say.includes("TypeError") || tick.say.includes("authenticatedUser"))).toBe(true);
    expect(ticks.at(-1)!.res.statusCode).toBe(500);
  });

  it("serves a static file before the routes and never reaches them", () => {
    const ticks = simulate(["static", ...DEFAULT_CHAIN], "file");
    expect(ticks.at(-1)!.res.statusCode).toBe(200);
    expect(ticks.some((tick) => tick.at.includes("getUser"))).toBe(false);
  });

  it("keeps every tick's state a snapshot, not a shared object", () => {
    const ticks = simulate(DEFAULT_CHAIN, "normal");
    expect(ticks[0]!.req.params).toBeNull();
    expect(ticks[0]!.res.statusCode).toBeNull();
  });

  it("gives every preset a plain sentence on every tick", () => {
    for (const preset of PRESETS) {
      for (const tick of simulate(DEFAULT_CHAIN, preset.id)) expect(tick.say.length).toBeGreaterThan(10);
    }
  });

  it("makes the same weak ETag for the same body", () => {
    expect(weakEtag("Viewing user tj")).toBe(weakEtag("Viewing user tj"));
    expect(weakEtag("Viewing user tj")).not.toBe(weakEtag("Viewing user ciaran"));
    expect(weakEtag("abc")).toMatch(/^W\/"3-/);
  });
});
