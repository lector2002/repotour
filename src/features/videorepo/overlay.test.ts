import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { SimpleScene, SimpleSceneRecord } from "@/contracts";
import { arrowForStep, ballPoint, cameraFrame, isLaneArrow, layoutScene, type SceneLayout } from "@/features/simpleworld/layout";
import { FRAME_HEIGHT, FRAME_WIDTH } from "@/features/video/layout";
import {
  BADGE_PX,
  BAND_TOP,
  SAFE,
  aboveBand,
  bandLayout,
  creditLine,
  followLine,
  insideSafe,
  pillBox,
  placeBadges,
  placeNames,
  type Measure,
} from "./overlay";

const measure: Measure = (text, font) => {
  const match = /(\d+(?:\.\d+)?)px/.exec(font);
  const px = match ? Number(match[1]) : 16;
  return text.length * px * 0.55;
};

const CAM_DIR = new THREE.Vector3(0.1, 0.8, 0.62).normalize();

function project(layout: SceneLayout, stepIndex: number, point: THREE.Vector3) {
  const frame = cameraFrame(layout, stepIndex, 15.5);
  const aspect = FRAME_WIDTH / BAND_TOP;
  const halfWidth = frame.width / 2;
  const halfHeight = halfWidth / aspect;
  const camera = new THREE.OrthographicCamera(-halfWidth, halfWidth, halfHeight, -halfHeight, 0.1, 200);
  const look = new THREE.Vector3(frame.centerX, 0.5, 0);
  camera.position.copy(look).addScaledVector(CAM_DIR, 40);
  camera.lookAt(look);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  const v = point.clone().project(camera);
  return { x: (v.x * 0.5 + 0.5) * FRAME_WIDTH, y: (-v.y * 0.5 + 0.5) * BAND_TOP };
}

function station(id: string, index: number, kind = "worker") {
  const names: Record<string, string> = {
    person: "You",
    entry: "Front door",
    router: "Signpost",
    checker: "Checkpoint",
    worker: "Page builder",
    helper: "Small tools",
    storage: "Memory box",
    package: "Helper library",
    answer: "Answer maker",
  };
  return { id, name: names[kind] ?? `Part ${index}`, sentence: "Does its part.", kind, module: "core" };
}

function step(stationId: string, say: string) {
  return { station: stationId, say, carrying: "a page request", file: "index.js", state: [{ name: "Status", value: "200" }] };
}

function twoStationScene(): SimpleScene {
  const stations = [station("you", 0, "person"), station("answer", 1, "entry")];
  const say = "You open a web page in your browser and ask Express for it.";
  return {
    title: "How Express sends your page",
    ball: "your page request",
    stations,
    steps: [step("you", say), step("answer", say), step("you", say), step("answer", say), step("you", say)],
  };
}

function sixStationScene(): SimpleScene {
  const kinds = ["person", "entry", "router", "checker", "helper", "answer"];
  const stations = kinds.map((kind, index) => station(`s${index}`, index, kind));
  const say = "The response side builds the page and sets its type and size.";
  return {
    title: "How Express sends your page",
    ball: "your page request",
    stations,
    steps: [step("s0", say), step("s1", say), step("s2", say), step("s3", say), step("s4", say), step("s5", say), step("s0", say)],
  };
}

function record(scene: SimpleScene, model = "deepseek-v4p1-flash-1214-ultrafast", provider?: string): SimpleSceneRecord {
  return {
    version: 3,
    owner: "expressjs",
    repo: "express",
    sha: "abc123",
    scene,
    model,
    ...(provider ? { provider } : {}),
    ms: 1000,
    attempts: 1,
    generatedAt: 1797500000000,
  };
}

function layoutFor(scene: SimpleScene, stepIndex: number) {
  const layout = layoutScene(scene);
  const say = scene.steps[stepIndex]!.say;
  const band = bandLayout(measure, say);
  const labels = scene.stations.map((entry, index) => ({
    id: entry.id,
    ...project(layout, stepIndex, new THREE.Vector3(layout.stations[index]!.x, 0, 0.95)),
  }));
  const badges = scene.stations.map((entry, index) => {
    const top = entry.kind === "person" ? 1.6 : entry.kind === "router" ? 2.2 : 2.0;
    return {
      id: entry.id,
      ...project(layout, stepIndex, new THREE.Vector3(layout.stations[index]!.x + 1.05, top + 0.1, 0)),
    };
  });
  return { layout, band, labels, badges };
}

describe("band layout", () => {
  it("keeps the caption and counter inside the safe margin and above the bottom edge", () => {
    const scene = sixStationScene();
    for (let index = 0; index < scene.steps.length; index += 1) {
      const say = scene.steps[index]!.say;
      const band = bandLayout(measure, say);
      expect(insideSafe(band.caption)).toBe(true);
      expect(insideSafe(band.counter)).toBe(true);
      expect(band.caption.y).toBeGreaterThanOrEqual(BAND_TOP);
      expect(band.counter.y).toBeGreaterThanOrEqual(BAND_TOP);
      expect(band.captionLines.join(" ")).toBe(say);
      expect(band.captionLines.length).toBeLessThanOrEqual(3);
      expect(band.caption.w).toBeLessThanOrEqual(1600);
    }
  });

  it("wraps a 14-word caption into at most 3 lines inside 1600 px", () => {
    const say = "You open a web page in your browser and ask Express for it.";
    const band = bandLayout(measure, say);
    expect(band.captionLines.join(" ")).toBe(say);
    expect(band.captionLines.length).toBeLessThanOrEqual(3);
    expect(band.caption.w).toBeLessThanOrEqual(1600);
  });

  it("puts the band under the picture so the 3D frame sits above it", () => {
    expect(BAND_TOP).toBeLessThan(FRAME_HEIGHT * 0.7);
    expect(SAFE.y + SAFE.h).toBeLessThanOrEqual(FRAME_HEIGHT);
  });
});

describe("overlays at every step", () => {
  for (const [label, makeScene] of [
    ["2-station scene", twoStationScene],
    ["6-station scene", sixStationScene],
  ] as const) {
    it(`keeps caption, counter, every visible name and badge safe and above the band for a ${label}`, () => {
      const scene = makeScene();
      for (let index = 0; index < scene.steps.length; index += 1) {
        const { band, labels, badges } = layoutFor(scene, index);
        expect(insideSafe(band.caption)).toBe(true);
        expect(insideSafe(band.counter)).toBe(true);
        expect(band.captionLines.join(" ")).toBe(scene.steps[index]!.say);
        const activeId = scene.steps[index]!.station;
        const names = placeNames(measure, scene.stations, labels, activeId, "sans-serif", BAND_TOP);
        for (const name of names) {
          if (!name.visible) continue;
          expect(insideSafe(name.box), `${label} step ${index} name ${name.id}`).toBe(true);
          expect(aboveBand(name.box, BAND_TOP), `${label} step ${index} name ${name.id}`).toBe(true);
        }
        const active = names.find((name) => name.id === activeId)!;
        expect(active.visible).toBe(true);
        for (const badge of placeBadges(badges, BAND_TOP)) {
          if (!badge.visible) continue;
          expect(badge.box.w).toBe(BADGE_PX);
          expect(insideSafe(badge.box), `${label} step ${index} badge ${badge.id}`).toBe(true);
          expect(aboveBand(badge.box, BAND_TOP), `${label} step ${index} badge ${badge.id}`).toBe(true);
        }
        const pill = pillBox(measure, "your request", FRAME_WIDTH / 2, BAND_TOP - 100, "sans-serif", BAND_TOP);
        expect(insideSafe(pill)).toBe(true);
        expect(aboveBand(pill, BAND_TOP)).toBe(true);
      }
    });
  }

  it("hides badges whose center is outside the safe area and keeps one inside", () => {
    const placed = placeBadges([
      { id: "left", x: -50, y: 300 },
      { id: "right", x: 1950, y: 300 },
      { id: "middle", x: 900, y: 300 },
    ]);
    expect(placed.find((badge) => badge.id === "left")!.visible).toBe(false);
    expect(placed.find((badge) => badge.id === "right")!.visible).toBe(false);
    expect(placed.find((badge) => badge.id === "middle")!.visible).toBe(true);
  });

  it("shows only the active name when names are closer than they can fit", () => {
    const scene = sixStationScene();
    const labels = scene.stations.map((entry, stationIndex) => ({ id: entry.id, x: 300 + stationIndex * 120, y: BAND_TOP - 200 }));
    const names = placeNames(measure, scene.stations, labels, "s2", "sans-serif", BAND_TOP);
    const visible = names.filter((name) => name.visible);
    expect(visible).toHaveLength(1);
    expect(visible[0]!.id).toBe("s2");
  });
});

describe("lane arrow step", () => {
  it("keeps the caption, counter, active name and badges safe on a lane arrow step", () => {
    const scene = sixStationScene();
    const layout = layoutScene(scene);
    const laneStep = scene.steps.findIndex((_, index) => {
      const arrow = arrowForStep(layout, index);
      return arrow !== null && isLaneArrow(arrow);
    });
    expect(laneStep).toBeGreaterThan(0);
    const { band, labels, badges } = layoutFor(scene, laneStep);
    expect(insideSafe(band.caption)).toBe(true);
    expect(insideSafe(band.counter)).toBe(true);
    const activeId = scene.steps[laneStep]!.station;
    const names = placeNames(measure, scene.stations, labels, activeId, "sans-serif", BAND_TOP);
    const active = names.find((name) => name.id === activeId)!;
    expect(active.visible).toBe(true);
    expect(insideSafe(active.box)).toBe(true);
    expect(aboveBand(active.box, BAND_TOP)).toBe(true);
    for (const badge of placeBadges(badges, BAND_TOP)) {
      if (!badge.visible) continue;
      expect(insideSafe(badge.box)).toBe(true);
      expect(aboveBand(badge.box, BAND_TOP)).toBe(true);
    }
    const arrow = arrowForStep(layout, laneStep)!;
    const point = ballPoint(arrow, 0.5);
    expect(Number.isFinite(point.x)).toBe(true);
  });
});

describe("cards", () => {
  it("uses one request line when the ball is a request and the ball itself otherwise", () => {
    const web = record(twoStationScene());
    expect(followLine(web)).toBe("Follow one request, step by step");
    const cli = record({
      title: "Coloring your words",
      ball: "the text to color",
      stations: [station("you", 0, "person"), station("worker", 1, "worker")],
      steps: [step("you", "You pick a color."), step("worker", "Chalk colors it."), step("you", "You see it."), step("worker", "Done."), step("you", "End.")],
    });
    expect(followLine(cli)).toBe("Follow the text to color, step by step");
  });

  it("uses the provider label in the credit line", () => {
    expect(creditLine(record(twoStationScene(), "deepseek-v4.1-flash", "OpenDesign"))).toBe(
      "Picture written by DeepSeek via OpenDesign (Nexus at its cap)",
    );
    expect(creditLine(record(twoStationScene(), "deepseek-v4.1-flash"))).toBe(
      "Picture written by DeepSeek via Nexus Auto",
    );
    expect(creditLine(record(twoStationScene(), "accounts/fireworks/models/glm-5p3"))).toBe(
      "Picture written by GLM via Nexus Auto",
    );
    expect(creditLine(record(twoStationScene(), "deepseek-v4.1-flash", "OpenDesign"))).not.toMatch(/Nexus Auto/);
  });
});
