import * as THREE from "three";
import type { TourPlan } from "./plan";
import { buildProp, type Prop } from "./props";
import { labelFor, roleFor, type Role } from "./roles";
import { at, COLORS, ease, easeOutBack, glowMat, lerp, mat, ramp, rbox, setGlow, shadowed } from "./kit";
import {
  BOARD, FLOOR, GATE_IN, GATE_OUT, HOUSE_DOOR, HOUSE_INSIDE, HOUSE_X, ROAD_Z, STATION_SCALE, STATION_Z,
  fitCamera, screenRect, stationXs, type Rect,
} from "./layout";
import { sceneAt, type Timeline } from "./timeline";

export type LabelSide = "above" | "below";

export type LabelRequest = { text: string; near: Rect; alpha: number; pop: number; side: LabelSide };

type PendingLabel = { text: string; targets: THREE.Object3D[]; alpha: number; pop: number; side?: LabelSide };

export type WorldFrame = { labels: LabelRequest[]; endCard: number };

export type World = {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  objects: Record<string, THREE.Object3D>;
  update: (tMs: number) => WorldFrame;
};

type Beat = { role: Role; label: string; prop: Prop & { plateMat: THREE.MeshStandardMaterial }; dock: THREE.Vector3 };

const TINTS = [0xffffff, 0x8fe8d4, 0xffb497, 0xffe07a];
const ROAD_SCALE = 2.8;
const DOCK_SCALE = 2.4;
const LYING = -1.05;
const TRAVEL_S = 1.1;
const ACTION_S = 2.4;

function labelState(t: number, from: number, to: number): { alpha: number; pop: number } {
  const inT = ramp(t, from, 0.35);
  const outT = 1 - ramp(t, to - 0.4, 0.4);
  return { alpha: Math.min(inT, outT), pop: easeOutBack(inT) };
}

// Squeeze a beat's motion when the voice timing leaves its scene short.
function paced(local: number, duration: number, need: number): number {
  return local * (need / Math.min(need, Math.max(duration - 0.3, 0.5)));
}

function along(points: THREE.Vector3[], k: number, hop = 0): THREE.Vector3 {
  if (points.length === 1) return points[0]!.clone();
  const lengths = points.slice(1).map((point, index) => point.distanceTo(points[index]!));
  const total = lengths.reduce((sum, value) => sum + value, 0) || 1;
  let distance = Math.min(Math.max(k, 0), 1) * total;
  for (let index = 0; index < lengths.length; index += 1) {
    const length = lengths[index]!;
    if (distance <= length || index === lengths.length - 1) {
      const local = length > 0 ? Math.min(distance / length, 1) : 1;
      const point = points[index]!.clone().lerp(points[index + 1]!, local);
      point.y += Math.abs(Math.sin(local * Math.PI)) * hop;
      return point;
    }
    distance -= length;
  }
  return points[points.length - 1]!.clone();
}

export function buildHouse() {
  const house = new THREE.Group();
  house.add(at(rbox(2.6, 2.2, 2.6, COLORS.cream, 0.18), 0, 1.1, 0));
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-1.65, 0);
  roofShape.lineTo(1.65, 0);
  roofShape.lineTo(0, 1.35);
  roofShape.closePath();
  const roof = shadowed(new THREE.Mesh(new THREE.ExtrudeGeometry(roofShape, { depth: 3.0, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }), mat(COLORS.coral)));
  roof.position.set(0, 2.2, -1.5);
  house.add(roof);
  const doorPivot = at(new THREE.Group(), 1.32, 0.05, -0.5);
  doorPivot.add(at(rbox(0.12, 1.4, 1.0, COLORS.slate, 0.05), 0, 0.7, 0.5));
  house.add(doorPivot);
  const windowMat = mat(COLORS.glass, { emissive: new THREE.Color(COLORS.bulbOn), emissiveIntensity: 0 });
  const window = at(rbox(0.7, 0.7, 0.1, windowMat, 0.05), -0.45, 1.35, 1.31);
  house.add(window);
  house.position.set(HOUSE_X, 0, ROAD_Z);
  return { house, doorPivot, windowMat };
}

function buildRoad() {
  const road = new THREE.Group();
  const length = FLOOR.x0 - (HOUSE_X + 1.3);
  road.add(at(rbox(length, 0.08, 1.7, COLORS.road, 0.04), HOUSE_X + 1.3 + length / 2, 0.04, ROAD_Z));
  for (let i = 0; i < 4; i += 1) road.add(at(rbox(0.7, 0.1, 0.14, COLORS.cream, 0.04), HOUSE_X + 2.4 + i * 1.5, 0.07, ROAD_Z));
  return road;
}

function buildOffice() {
  const office = new THREE.Group();
  const cx = (FLOOR.x0 + FLOOR.x1) / 2;
  const width = FLOOR.x1 - FLOOR.x0;
  office.add(at(rbox(width, 0.3, FLOOR.z1 - FLOOR.z0, COLORS.cream, 0.12), cx, 0.15, 0));
  office.add(at(rbox(width, 3, 0.4, COLORS.cream, 0.12), cx, 1.8, FLOOR.z0 - 0.2));
  const trimMat = glowMat(COLORS.off);
  office.add(at(rbox(width + 0.3, 0.5, 0.7, trimMat, 0.12), cx, 3.45, FLOOR.z0 - 0.2));
  const gapLow = ROAD_Z - 1.2;
  const gapHigh = ROAD_Z + 1.2;
  office.add(at(rbox(0.4, 3, gapLow - FLOOR.z0 + 0.4, COLORS.cream, 0.12), FLOOR.x0 + 0.2, 1.8, (FLOOR.z0 - 0.4 + gapLow) / 2));
  // The wall in front of the gate stays low so it never hides the letter going through.
  office.add(at(rbox(0.4, 0.9, FLOOR.z1 - gapHigh, COLORS.cream, 0.12), FLOOR.x0 + 0.2, 0.75, (gapHigh + FLOOR.z1) / 2));
  office.add(at(rbox(0.5, 0.6, gapHigh - gapLow + 0.2, COLORS.cream, 0.1), FLOOR.x0 + 0.2, 3.0, ROAD_Z));
  const gate = at(rbox(0.16, 2.2, 2.2, COLORS.slate, 0.06), FLOOR.x0 + 0.2, 1.4, ROAD_Z);
  office.add(gate);
  return { office, trimMat, gate };
}

export function buildLetter(kind: TourPlan["traveller"]) {
  const letter = new THREE.Group();
  const paperMat = mat(0xffffff);
  const paper = new THREE.Group();
  if (kind === "envelope") {
    paper.add(rbox(1.15, 0.78, 0.1, paperMat, 0.05));
    const flap = new THREE.Shape();
    flap.moveTo(-0.55, 0.37);
    flap.lineTo(0.55, 0.37);
    flap.lineTo(0, -0.08);
    flap.closePath();
    const flapMesh = new THREE.Mesh(new THREE.ShapeGeometry(flap), mat(0x9aa8b8));
    flapMesh.position.z = 0.056;
    paper.add(flapMesh);
    paper.add(at(rbox(0.34, 0.34, 0.05, COLORS.accent, 0.05), 0.33, 0.16, 0.06));
  } else {
    paper.add(rbox(0.82, 1.06, 0.07, paperMat, 0.04));
    for (let i = 0; i < 4; i += 1) paper.add(at(rbox(i === 3 ? 0.35 : 0.56, 0.06, 0.02, COLORS.slate, 0.01), i === 3 ? -0.1 : 0, 0.3 - i * 0.18, 0.045));
  }
  letter.add(paper);
  const check = new THREE.Group();
  const short = at(rbox(0.12, 0.3, 0.04, COLORS.check, 0.02), -0.13, -0.12, 0.09);
  short.rotation.z = 0.7;
  const long = at(rbox(0.12, 0.6, 0.04, COLORS.check, 0.02), 0.1, -0.02, 0.09);
  long.rotation.z = -0.6;
  check.add(short, long);
  check.visible = false;
  letter.add(check);
  const parcel = new THREE.Group();
  parcel.add(rbox(1.0, 0.72, 0.72, COLORS.cardboard, 0.06));
  parcel.add(at(rbox(1.02, 0.74, 0.16, COLORS.accent, 0.03), 0, 0, 0));
  parcel.add(at(rbox(0.16, 0.74, 0.74, COLORS.accent, 0.03), 0, 0, 0));
  parcel.visible = false;
  letter.add(parcel);
  return { letter, paper, paperMat, check, parcel };
}

export function buildWorld(plan: TourPlan, timeline: Timeline): World {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.bg);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xc9d2dc, 1.7));
  const centerX = (BOARD.x0 + BOARD.x1) / 2;
  const sun = new THREE.DirectionalLight(0xfff6ea, 2.2);
  sun.position.set(centerX - 8, 20, 12);
  sun.target.position.set(centerX, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 6;
  sun.shadow.blurSamples = 16;
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 70 });
  sun.shadow.bias = -0.0006;
  scene.add(sun, sun.target);

  const board = at(rbox(BOARD.x1 - BOARD.x0, 0.6, BOARD.z1 - BOARD.z0, COLORS.ground, 0.3), centerX, -0.3, 0);
  const { house, doorPivot, windowMat } = buildHouse();
  const road = buildRoad();
  const { office, trimMat, gate } = buildOffice();
  const { letter, paper, paperMat, check, parcel } = buildLetter(plan.traveller);
  scene.add(board, house, road, office, letter);

  const xs = stationXs(plan.tiles.length);
  const beats: Beat[] = plan.tiles.map((tile, index) => {
    const role = roleFor(tile.icon, index);
    const prop = buildProp(role);
    prop.group.position.set(xs[index]!, 0.3, STATION_Z);
    prop.group.userData.baseScale = STATION_SCALE;
    scene.add(prop.group);
    const dock = prop.dock.clone().multiplyScalar(STATION_SCALE).add(prop.group.position);
    return { role, label: labelFor(tile.label, role), prop, dock };
  });
  const startBeat = beats.findIndex((beat) => beat.role === "start");
  const camera = fitCamera();
  const scenes = timeline.scenes;
  const travellerWord = plan.traveller === "doc" ? "Command" : "Request";
  const answerWord = plan.traveller === "doc" ? "Result" : "Answer";

  const objects: Record<string, THREE.Object3D> = { board, house, road, office, letter };
  beats.forEach((beat, index) => {
    objects[`station-${index}`] = beat.prop.group;
  });

  const popIn = (object: THREE.Object3D, k: number, overshoot = false) => {
    const s = overshoot ? easeOutBack(k) : ease(k);
    const base = (object.userData.baseScale as number | undefined) ?? 1;
    object.scale.setScalar(Math.max(s * base, 0.001));
    object.visible = s > 0.002;
  };

  // Where the letter rests once beat `upTo` (exclusive) is done.
  const restAfter = (upTo: number): THREE.Vector3 => {
    for (let index = upTo - 1; index >= 0; index -= 1) {
      if (beats[index]!.role !== "start") return beats[index]!.dock.clone();
    }
    return GATE_OUT.clone();
  };

  const update = (tMs: number): WorldFrame => {
    const index = sceneAt(scenes, tMs);
    const current = scenes[index]!;
    const local = (tMs - current.startMs) / 1000;
    const duration = current.durationMs / 1000;
    const kind = current.kind;
    const beatNow = kind === "tile" ? current.tile : -1;
    const beatsBefore = kind === "tile" ? current.tile : kind === "recap" || kind === "end" ? beats.length : 0;
    const labels: PendingLabel[] = [];

    // Opening shot: the world builds itself, piece by piece.
    const open = kind === "title" ? local : 99;
    popIn(board, ramp(open, 0, 0.5));
    popIn(house, ramp(open, 0.3, 0.5));
    popIn(road, ramp(open, 0.6, 0.5));
    popIn(office, ramp(open, 0.9, 0.5));
    beats.forEach((beat, i) => popIn(beat.prop.group, ramp(open, 1.2 + i * 0.15, 0.5), true));

    // Each step's action: done before, running now, waiting after.
    const t = kind === "tile" ? paced(local, duration, (beats[beatNow]?.role === "start" ? 0.3 : TRAVEL_S + 0.1) + ACTION_S + 0.2) : 0;
    const actionStart = (beat: Beat) => (beat.role === "start" ? 0.3 : TRAVEL_S + 0.1);
    const kOf = (i: number) => (i < beatsBefore ? 1 : i === beatNow ? ramp(t, actionStart(beats[i]!), ACTION_S) : 0);
    beats.forEach((beat, i) => beat.prop.act(kOf(i)));

    // The app switches on: with a start step it is that step's lever; without one the building opens in the opening shot.
    const power = startBeat >= 0 ? ease(ramp(kOf(startBeat), 0.3, 0.3)) : ease(ramp(open, 2.6, 0.8));
    setGlow(trimMat, COLORS.off, COLORS.accentLight, power, 0.35);
    beats.forEach((beat) => setGlow(beat.prop.plateMat, 0xcfd6de, COLORS.accentLight, power, 0.3));
    const gateOpen = startBeat === 0 ? ease(ramp(kOf(0), 0.65, 0.3)) : kind === "title" ? ease(ramp(open, 2.8, 0.8)) : 1;
    gate.position.y = 1.4 + gateOpen * 2.0;
    gate.scale.y = Math.max(1 - gateOpen * 0.75, 0.05);

    // The letter's look: tinted by each change step, checked by a test step, boxed by a send step.
    let tints = 0;
    let checked = false;
    let boxed = false;
    beats.forEach((beat, i) => {
      const k = kOf(i);
      const changed = beat.prop.changeAt !== null && k >= beat.prop.changeAt;
      if (!changed) return;
      if (beat.role === "transform") tints += 1;
      if (beat.role === "test") checked = true;
      if (beat.role === "send") boxed = true;
    });

    let pos = GATE_OUT.clone();
    let scale = ROAD_SCALE;
    let tilt = 0;
    let shown = 1;
    let houseDoor = 0;
    let houseLit = 0;
    let houseBump = 0;
    let endCard = 0;

    if (kind === "title") {
      shown = 0;
    } else if (kind === "overview") {
      const s = paced(local, duration, 5.8);
      houseDoor = ease(ramp(s, 0.3, 0.6)) - ease(ramp(s, 5.0, 0.6));
      shown = easeOutBack(ramp(s, 0.7, 0.6));
      pos = along([HOUSE_DOOR, GATE_OUT], ease(ramp(s, 1.4, 3.8)), 0.5);
      labels.push({ text: travellerWord, targets: [letter], side: "below", ...labelState(s, 0.9, Math.max(4.6, duration - 0.4)) });
    } else if (kind === "tile") {
      const beat = beats[beatNow]!;
      if (beat.role === "start") {
        pos = restAfter(beatNow);
        if (!pos.equals(GATE_OUT)) {
          scale = DOCK_SCALE;
          tilt = LYING;
        }
      } else {
        const from = restAfter(beatNow);
        const travel = ease(ramp(t, 0, TRAVEL_S));
        const path = from.equals(GATE_OUT) ? [GATE_OUT, GATE_IN, new THREE.Vector3(beat.dock.x, GATE_IN.y, ROAD_Z), beat.dock] : [from, beat.dock];
        pos = along(path, travel, from.equals(GATE_OUT) ? 0.7 : 1.5);
        const fromScale = from.equals(GATE_OUT) ? ROAD_SCALE : DOCK_SCALE;
        scale = lerp(fromScale, DOCK_SCALE, travel);
        tilt = lerp(from.equals(GATE_OUT) ? 0 : LYING, LYING, travel);
        if (beat.role === "send") {
          const k = kOf(beatNow);
          const sink = ease(ramp(k, 0, 0.4)) - easeOutBack(ramp(k, 0.45, 0.25));
          pos.y -= sink * 0.6;
          scale *= 1 - ease(ramp(k, 0.1, 0.3)) * 0.7 + ease(ramp(k, 0.45, 0.25)) * 0.7;
        }
      }
      labels.push({ text: beat.label, targets: beat.role === "start" ? [beat.prop.group] : [beat.prop.group, letter], side: "below", ...labelState(t, actionStart(beat) - 0.1, Math.max(actionStart(beat) + ACTION_S + 0.8, duration - 0.4)) });
    } else if (kind === "recap") {
      const s = paced(local, duration, 6.0);
      const from = restAfter(beats.length);
      const atGate = from.equals(GATE_OUT);
      const wrap = boxed ? 0 : easeOutBack(ramp(s, 0, 0.5));
      if (!boxed && s >= 0.3) boxed = true;
      const aisle = new THREE.Vector3(from.x, 1.35, ROAD_Z);
      const path = atGate ? [GATE_OUT, HOUSE_DOOR, HOUSE_INSIDE] : [from, aisle, GATE_IN, GATE_OUT, HOUSE_DOOR, HOUSE_INSIDE];
      const go = ease(ramp(s, 0.6, 4.2));
      pos = along(path, go, 0.45);
      const insideStart = 0.9;
      scale = lerp(atGate ? ROAD_SCALE : DOCK_SCALE, ROAD_SCALE, ease(ramp(go, 0, 0.25))) * (1 - ease(ramp(go, insideStart, 0.1)));
      if (wrap > 0 && wrap < 1) scale *= 0.7 + 0.3 * wrap;
      tilt = lerp(atGate ? 0 : LYING, 0, ease(ramp(go, 0, 0.2)));
      houseDoor = ease(ramp(s, 3.6, 0.5)) - ease(ramp(s, 5.0, 0.5));
      houseLit = ease(ramp(s, 4.9, 0.4));
      houseBump = ramp(s, 4.9, 0.6);
      shown = 1 - ramp(go, 0.97, 0.03);
      labels.push({ text: answerWord, targets: [letter], side: "below", ...labelState(s, 0.7, Math.min(4.6, duration - 0.4)) });
    } else {
      shown = 0;
      houseLit = 1;
      endCard = ease(ramp(local, 0, 0.6));
    }

    if (kind === "title") {
      labels.push({ text: plan.repo, targets: [office], ...labelState(local, 1.8, Math.max(3.5, duration - 0.4)) });
    }

    doorPivot.rotation.y = -houseDoor * 1.5;
    setGlow(windowMat, COLORS.glass, COLORS.bulbOn, houseLit, 0.8);
    house.scale.multiplyScalar(1 + Math.sin(houseBump * Math.PI) * 0.08);

    paperMat.color.set(TINTS[tints % TINTS.length]!);
    check.visible = checked && !boxed;
    paper.visible = !boxed;
    parcel.visible = boxed;
    letter.position.copy(pos);
    letter.rotation.set(tilt, 0, 0);
    const size = scale * shown;
    letter.scale.setScalar(Math.max(size, 0.001));
    letter.visible = size > 0.01;

    const placed: LabelRequest[] = [];
    for (const label of labels) {
      if (label.alpha <= 0.01) continue;
      const rects = label.targets.filter((target) => target.visible).map((target) => screenRect(target, camera));
      const near = rects.reduce<Rect | null>((sum, rect) => unionRect(sum, rect), null);
      if (near) placed.push({ text: label.text, near, alpha: label.alpha, pop: label.pop, side: label.side ?? "above" });
    }
    return { labels: placed, endCard };
  };

  update(0);
  return { scene, camera, objects, update };
}

function unionRect(a: Rect | null, b: Rect | null): Rect | null {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}
