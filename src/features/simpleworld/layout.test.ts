import { describe, expect, it } from "vitest";
import type { SimpleScene } from "@/contracts";
import { arrowForStep, ballLabel, ballPoint, cameraFrame, GAP, isLaneArrow, LANE_Z, layoutScene, type Arrow } from "./layout";

function station(id: string, index: number, kind = "worker") {
  return { id, name: `Part ${index}`, sentence: "Does its part of the job.", kind, module: "core" };
}

function step(stationId: string) {
  return { station: stationId, say: "The ball moves on to the next part.", carrying: "a page request", file: "index.js", state: [{ name: "Status", value: "200" }] };
}

function twoStationScene(): SimpleScene {
  return {
    title: "Two parts",
    ball: "a request",
    stations: [station("door", 0), station("worker", 1)],
    steps: [step("door"), step("worker"), step("door"), step("worker"), step("door")],
  };
}

function sixStationScene(): SimpleScene {
  const ids = ["a", "b", "c", "d", "e", "f"];
  return {
    title: "Six parts",
    ball: "a request",
    stations: ids.map((id, index) => station(id, index)),
    steps: [step("a"), step("b"), step("c"), step("d"), step("e"), step("f"), step("a")],
  };
}

function distanceToStation(point: { x: number; z: number }, x: number): number {
  return Math.hypot(point.x - x, point.z - 0);
}

describe("layoutScene", () => {
  it("orders stations by first use in the steps, then unused ones", () => {
    const scene: SimpleScene = {
      title: "Order",
      ball: "a request",
      stations: [station("unused", 0), station("second", 1), station("first", 2)],
      steps: [step("first"), step("second"), step("first"), step("second"), step("first")],
    };
    const layout = layoutScene(scene);
    expect(layout.stations.map((entry) => entry.id)).toEqual(["first", "second", "unused"]);
    expect(layout.stations.map((entry) => entry.x)).toEqual([-GAP, 0, GAP]);
    expect(layout.stations.every((entry) => entry.z === 0)).toBe(true);
  });

  it("places two stations on one row around the centre", () => {
    const layout = layoutScene(twoStationScene());
    expect(layout.stations).toEqual([
      { id: "door", x: -2, z: 0 },
      { id: "worker", x: 2, z: 0 },
    ]);
  });

  it("places six stations with GAP 4", () => {
    const layout = layoutScene(sixStationScene());
    expect(layout.stations.map((entry) => entry.x)).toEqual([-10, -6, -2, 2, 6, 10]);
  });

  it("deduplicates arrows by pair", () => {
    const layout = layoutScene(twoStationScene());
    expect(layout.arrows).toHaveLength(2);
    expect(layout.arrows.map((arrow) => `${arrow.from}>${arrow.to}`).sort()).toEqual(["door>worker", "worker>door"]);
  });

  it("offsets opposite neighbour arrows to opposite sides", () => {
    const layout = layoutScene(twoStationScene());
    const forward = layout.arrows.find((arrow) => arrow.from === "door" && arrow.to === "worker")!;
    const backward = layout.arrows.find((arrow) => arrow.from === "worker" && arrow.to === "door")!;
    expect(forward.points.every((point) => point.z === 0.6)).toBe(true);
    expect(backward.points.every((point) => point.z === -0.6)).toBe(true);
    for (const point of forward.points) expect(point.y).toBe(0.05);
  });

  it("sends the answer back to the first station on the back lane, clear of every figure", () => {
    const scene = sixStationScene();
    const layout = layoutScene(scene);
    const back = layout.arrows.find((arrow) => arrow.from === "f" && arrow.to === "a")!;
    expect(back.points).toHaveLength(4);
    expect(back.points[1]!.z).toBe(-LANE_Z);
    expect(back.points[2]!.z).toBe(-LANE_Z);
    for (const arrow of layout.arrows) {
      for (const point of arrow.points) {
        for (const entry of layout.stations) {
          if (entry.id === arrow.from || entry.id === arrow.to) continue;
          expect(distanceToStation(point, entry.x), `${arrow.from}>${arrow.to} near ${entry.id}`).toBeGreaterThan(0.8);
        }
      }
    }
  });

  it("returns null for step 0 and the matching arrow for later steps", () => {
    const layout = layoutScene(twoStationScene());
    expect(arrowForStep(layout, 0)).toBeNull();
    expect(arrowForStep(layout, 1)).toBe(layout.arrows.find((arrow) => arrow.from === "door" && arrow.to === "worker"));
    expect(arrowForStep(layout, 2)).toBe(layout.arrows.find((arrow) => arrow.from === "worker" && arrow.to === "door"));
  });

  it("puts the ball at the edge of the target station at t = 1 and in the middle at t = 0.5", () => {
    const layout = layoutScene(twoStationScene());
    const arrow = layout.arrows.find((entry) => entry.from === "door" && entry.to === "worker")!;
    const end = ballPoint(arrow, 1);
    const target = layout.stations.find((entry) => entry.id === "worker")!;
    expect(Math.abs(end.x - target.x)).toBeCloseTo(1, 5);
    expect(end.y).toBe(0.4);
    const mid = ballPoint(arrow, 0.5);
    expect(mid.x).toBeCloseTo(0, 5);
    expect(mid.y).toBe(0.4);
  });

  it("tells lane arrows from neighbour arrows", () => {
    const layout = layoutScene(sixStationScene());
    const lane = layout.arrows.filter((arrow) => isLaneArrow(arrow));
    const neighbours = layout.arrows.filter((arrow) => !isLaneArrow(arrow));
    expect(lane.map((arrow) => `${arrow.from}>${arrow.to}`)).toEqual(["f>a"]);
    expect(neighbours.map((arrow) => `${arrow.from}>${arrow.to}`)).toEqual(["a>b", "b>c", "c>d", "d>e", "e>f"]);
    for (const arrow of lane) expect(arrow.points.length).toBeGreaterThan(2);
    for (const arrow of neighbours) expect(arrow.points).toHaveLength(2);
  });

  it("follows a long hop by length", () => {
    const layout = layoutScene(sixStationScene());
    const back: Arrow = layout.arrows.find((arrow) => arrow.from === "f" && arrow.to === "a")!;
    const end = ballPoint(back, 1);
    const target = layout.stations.find((entry) => entry.id === "a")!;
    expect(end.x).toBeCloseTo(target.x, 5);
    expect(end.z).toBeCloseTo(-1, 5);
  });
});

describe("ballLabel", () => {
  it("says your request until an answer station", () => {
    const scene: SimpleScene = {
      title: "Answer trip",
      ball: "a request",
      stations: [station("you", 0, "person"), station("door", 1, "entry"), station("page", 2, "answer")],
      steps: [step("you"), step("door"), step("page"), step("door"), step("you")],
    };
    expect(ballLabel(scene, 0)).toBe("your request");
    expect(ballLabel(scene, 1)).toBe("your request");
    expect(ballLabel(scene, 2)).toBe("the answer");
    expect(ballLabel(scene, 3)).toBe("the answer");
    expect(ballLabel(scene, 4)).toBe("the answer");
  });

  it("says the answer once the ball revisits a station", () => {
    const scene: SimpleScene = {
      title: "Revisit trip",
      ball: "a request",
      stations: [station("you", 0, "person"), station("door", 1, "entry"), station("shelf", 2, "storage")],
      steps: [step("you"), step("door"), step("shelf"), step("door"), step("you")],
    };
    expect(ballLabel(scene, 0)).toBe("your request");
    expect(ballLabel(scene, 1)).toBe("your request");
    expect(ballLabel(scene, 2)).toBe("your request");
    expect(ballLabel(scene, 3)).toBe("the answer");
    expect(ballLabel(scene, 4)).toBe("the answer");
  });
});

describe("cameraFrame", () => {
  const BASE = 9.5;

  it("frames the whole row plus a margin at step 0", () => {
    const layout = layoutScene(sixStationScene());
    const frame = cameraFrame(layout, 0, BASE);
    expect(frame.centerX).toBeCloseTo(0, 5);
    expect(frame.width).toBeCloseTo(20 + 4, 5);
  });

  it("frames both ends of a lane arrow during the travel and at rest", () => {
    const layout = layoutScene(sixStationScene());
    for (const stepIndex of [6]) {
      const arrow = arrowForStep(layout, stepIndex);
      expect(isLaneArrow(arrow!)).toBe(true);
      const frame = cameraFrame(layout, stepIndex, BASE);
      expect(frame.centerX).toBeCloseTo((-10 + 10) / 2, 5);
      expect(frame.width).toBeCloseTo(20 + 4, 5);
    }
  });

  it("frames the active station otherwise with room for both neighbours", () => {
    const layout = layoutScene(sixStationScene());
    const mid = cameraFrame(layout, 2, BASE);
    expect(mid.centerX).toBeCloseTo(layout.stations[2]!.x, 5);
    expect(mid.width).toBe(3 * GAP);
    expect(cameraFrame(layout, 2, 40).width).toBe(3 * GAP);
    const narrow = cameraFrame(layout, 0, 40);
    expect(narrow.width).toBe(40);
    const narrowLane = cameraFrame(layout, 6, 40);
    expect(narrowLane.width).toBe(40);
  });

  it("keeps every middle station either fully inside or fully outside the frame", () => {
    const scene = sixStationScene();
    const layout = layoutScene(scene);
    for (let stepIndex = 1; stepIndex <= 5; stepIndex += 1) {
      const frame = cameraFrame(layout, stepIndex, BASE);
      const left = frame.centerX - frame.width / 2;
      const right = frame.centerX + frame.width / 2;
      const activeId = scene.steps[stepIndex]!.station;
      const activeIndex = layout.stations.findIndex((entry) => entry.id === activeId);
      for (const entry of layout.stations) {
        const inside = entry.x - 1.5 >= left && entry.x + 1.5 <= right;
        const outside = entry.x + 0.9 <= left || entry.x - 0.9 >= right;
        expect(inside || outside, `step ${stepIndex} station ${entry.id}`).toBe(true);
        if (entry.id === activeId) expect(inside, `step ${stepIndex} active`).toBe(true);
      }
      for (const neighbourIndex of [activeIndex - 1, activeIndex + 1]) {
        const neighbour = layout.stations[neighbourIndex];
        if (!neighbour) continue;
        expect(neighbour.x - 1.5, `step ${stepIndex} neighbour ${neighbour.id}`).toBeGreaterThanOrEqual(left);
        expect(neighbour.x + 1.5, `step ${stepIndex} neighbour ${neighbour.id}`).toBeLessThanOrEqual(right);
      }
    }
  });
});
