import { describe, expect, it } from "vitest";
import type { VideoIcon } from "@/contracts";
import * as THREE from "three";
import { insideSafe, screenRect, stationXs } from "./layout";
import { LABEL_H, placeLabel } from "./overlay";
import type { TourPlan } from "./plan";
import { buildTimeline } from "./timeline";
import { buildWorld } from "./world";

const ICON_SETS: VideoIcon[][] = [
  ["gear"],
  ["gear", "route"],
  ["wrench", "layers", "doc"],
  ["gear", "route", "eye", "outbox"],
  ["door", "inbox", "layers", "outbox", "doc"],
  ["route", "database", "shield", "plug", "wrench"],
  ["search", "box", "globe", "terminal", "shield"],
];

function plan(icons: VideoIcon[], traveller: TourPlan["traveller"] = "envelope"): TourPlan {
  return {
    owner: "o",
    repo: "a-rather-long-repository-name",
    tagline: "A tool.",
    overview: "Follow it.",
    recap: "That is it.",
    startFile: "a.ts",
    traveller,
    tiles: icons.map((icon, index) => ({ key: `part-${index}`, label: `Part number ${index}`, icon, caption: "C." })),
  };
}

describe("stationXs", () => {
  it("spreads 1 to 5 stations inside the floor in order", () => {
    for (let count = 1; count <= 5; count += 1) {
      const xs = stationXs(count);
      expect(xs).toHaveLength(count);
      xs.slice(1).forEach((x, index) => expect(x).toBeGreaterThan(xs[index]!));
      expect(Math.min(...xs)).toBeGreaterThan(1.5);
      expect(Math.max(...xs)).toBeLessThan(13.5);
    }
  });
});

describe("buildWorld", () => {
  it("keeps every object and label inside the 8% margin for the whole video", () => {
    for (const icons of ICON_SETS) {
      for (const traveller of ["envelope", "doc"] as const) {
        const tour = plan(icons, traveller);
        const timeline = buildTimeline(tour);
        const world = buildWorld(tour, timeline);
        for (let t = 0; t < timeline.totalMs; t += 250) {
          const frame = world.update(t);
          for (const [name, object] of Object.entries(world.objects)) {
            if (!object.visible) continue;
            const rect = screenRect(object, world.camera);
            if (rect) expect(insideSafe(rect), `${icons.join(",")} ${name} at ${t} ms`).toBe(true);
          }
          for (const label of frame.labels) {
            const rect = placeLabel(label.near, label.text.length * 28 + 52, label.side);
            expect(insideSafe(rect), `label ${label.text} at ${t} ms`).toBe(true);
            expect(label.text.split(/\s+/).length).toBeLessThanOrEqual(3);
          }
        }
      }
    }
  });

  // Stations stand in one row, so with this camera a prop can only hide a neighbour if their footprints meet.
  it("keeps the stations' footprints apart in their row", () => {
    for (const icons of ICON_SETS) {
      const tour = plan(icons);
      const timeline = buildTimeline(tour);
      const world = buildWorld(tour, timeline);
      world.update(timeline.totalMs - 1);
      const boxes = icons.map((_, index) => new THREE.Box3().setFromObject(world.objects[`station-${index}`]!));
      boxes.slice(1).forEach((box, index) => expect(box.min.x - boxes[index]!.max.x, icons.join(",")).toBeGreaterThan(0.15));
    }
  });

  it("shows at most one label at a time while a step plays", () => {
    const tour = plan(["gear", "route", "eye", "outbox"]);
    const timeline = buildTimeline(tour);
    const world = buildWorld(tour, timeline);
    for (const scene of timeline.scenes.filter((entry) => entry.kind === "tile")) {
      for (let t = scene.startMs; t < scene.startMs + scene.durationMs; t += 200) {
        expect(world.update(t).labels.length).toBeLessThanOrEqual(1);
      }
    }
  });

  it("shows the end card only in the last scene", () => {
    const tour = plan(["gear", "route"]);
    const timeline = buildTimeline(tour);
    const world = buildWorld(tour, timeline);
    const end = timeline.scenes[timeline.scenes.length - 1]!;
    expect(world.update(end.startMs - 10).endCard).toBe(0);
    expect(world.update(end.startMs + 1500).endCard).toBe(1);
  });

  it("puts a label above its object when there is room", () => {
    const rect = placeLabel({ x: 900, y: 600, w: 120, h: 100 }, 300);
    expect(rect.y + LABEL_H).toBeLessThanOrEqual(600);
  });
});
