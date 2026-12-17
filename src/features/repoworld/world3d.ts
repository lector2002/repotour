import * as THREE from "three";
import { buildProp, DESK_TOP, type Prop } from "@/features/videoworld/props";
import { at, COLORS, ease, easeOutBack, lerp, mat, ramp, rbox, setGlow } from "@/features/videoworld/kit";
import { buildHouse, buildLetter } from "@/features/videoworld/world";
import type { Role } from "@/features/videoworld/roles";
import { AISLE_Z, FLOOR_X0, GAP, HOUSE_POS, IN_Z, OUT_Z, layoutWorld, routerZone, worldBounds, type Placed } from "./layout";
import type { LayerKind, Origin, StationKind, Tick } from "./types";

export type Pose = { ticks: Tick[]; index: number; frac: number };

export type LabelPos = { id: string; x: number; y: number; side: "above" | "below"; visible: boolean };

export type LiveWorld = {
  render: (pose: Pose) => void;
  resize: (width: number, height: number) => void;
  labels: () => LabelPos[];
  dispose: () => void;
};

export const ORIGIN_COLORS: Record<Origin, number> = {
  repo: 0x7fded0,
  package: 0xc4b8f2,
  app: 0xf4cf7c,
  client: 0xcfd6de,
};

const ROLE_OF: Partial<Record<StationKind, Role>> = {
  gate: "start",
  handle: "config",
  router: "route",
  read: "read",
  store: "store",
  press: "transform",
  check: "test",
  send: "send",
  stamp: "test",
  compare: "read",
};

const TRAVEL_Y = 1.5;
const LETTER_SCALE = 1.9;
const LETTER_TILT = -0.75;
const ERROR_RED = 0xef5b5b;

type Station = { placed: Placed; prop: Prop & { plateMat: THREE.MeshStandardMaterial }; dock: THREE.Vector3; origin: Origin };

function customProp(kind: StationKind): Prop & { plateMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const plateMat = mat(0xcfd6de, { emissive: new THREE.Color(COLORS.accentLight), emissiveIntensity: 0 });
  group.add(at(rbox(1.7, 0.1, 1.7, plateMat, 0.08), 0, 0.05, 0));
  if (kind === "aid") {
    group.add(at(rbox(1.5, 0.2, 1.3, COLORS.slate, 0.07), 0, DESK_TOP - 0.1, 0));
    for (const [x, z] of [[-0.6, -0.5], [0.6, -0.5], [-0.6, 0.5], [0.6, 0.5]] as const) group.add(at(rbox(0.14, 0.8, 0.14, COLORS.slate, 0.04), x, 0.46, z));
    const kit = new THREE.Group();
    kit.add(rbox(0.9, 0.62, 0.62, COLORS.cream, 0.1));
    kit.add(at(rbox(0.5, 0.14, 0.05, ERROR_RED, 0.02), 0, 0, 0.32));
    kit.add(at(rbox(0.14, 0.5, 0.05, ERROR_RED, 0.02), 0, 0, 0.32));
    kit.position.set(0, DESK_TOP + 0.45, -0.35);
    group.add(kit);
    const act = (k: number) => {
      const pop = Math.sin(Math.min(Math.max(k, 0), 1) * Math.PI);
      kit.scale.setScalar(1 + pop * 0.25);
      kit.rotation.y = ease(k) * Math.PI * 2;
    };
    act(0);
    return { group, dock: new THREE.Vector3(0, DESK_TOP + 0.12, 0.35), anchor: kit, act, changeAt: null, plateMat };
  }
  // The last stop: a kiosk whose sign flips up when it answers.
  group.add(at(rbox(1.3, 1.5, 1.0, COLORS.slate, 0.1), 0, 0.8, -0.2));
  group.add(at(rbox(1.1, 0.12, 0.5, COLORS.cream, 0.04), 0, 1.0, 0.45));
  const signPivot = at(new THREE.Group(), 0, 1.6, -0.2);
  const signMat = mat(COLORS.off);
  signPivot.add(at(rbox(1.1, 0.7, 0.12, signMat, 0.06), 0, 0.35, 0));
  group.add(signPivot);
  const act = (k: number) => {
    signPivot.rotation.x = lerp(-Math.PI / 2, 0, easeOutBack(ramp(k, 0, 0.6)));
    signMat.color.set(k > 0.01 ? 0xf6b26b : COLORS.off);
  };
  act(0);
  return { group, dock: new THREE.Vector3(0, 1.2, 0.5), anchor: signPivot, act, changeAt: null, plateMat };
}

function propFor(kind: StationKind) {
  const role = ROLE_OF[kind];
  return role ? buildProp(role) : customProp(kind);
}

function along(points: THREE.Vector3[], k: number, hop: number): THREE.Vector3 {
  const lengths = points.slice(1).map((p, i) => p.distanceTo(points[i]!));
  const total = lengths.reduce((a, b) => a + b, 0);
  if (total === 0) {
    const p = points[0]!.clone();
    p.y += Math.sin(Math.min(Math.max(k, 0), 1) * Math.PI) * hop;
    return p;
  }
  let d = Math.min(Math.max(k, 0), 1) * total;
  for (let i = 0; i < lengths.length; i += 1) {
    if (d <= lengths[i]! || i === lengths.length - 1) {
      const local = lengths[i]! > 0 ? Math.min(d / lengths[i]!, 1) : 1;
      return points[i]!.clone().lerp(points[i + 1]!, local);
    }
    d -= lengths[i]!;
  }
  return points.at(-1)!.clone();
}

export function createWorld(
  canvas: HTMLCanvasElement,
  chain: LayerKind[],
  stationInfo: Record<string, { kind: StationKind; origin: Origin }>,
  kindOfLayer: (id: string) => string,
): LiveWorld {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.bg);
  const placed = layoutWorld(chain);
  const bounds = worldBounds(placed);
  const cx = (bounds.x0 + bounds.x1) / 2;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xc9d2dc, 1.7));
  const sun = new THREE.DirectionalLight(0xfff6ea, 2.2);
  sun.position.set(cx - 8, 20, 12);
  sun.target.position.set(cx, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 6;
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 18, bottom: -18, near: 1, far: 80 });
  sun.shadow.bias = -0.0006;
  scene.add(sun, sun.target);

  scene.add(at(rbox(bounds.x1 - bounds.x0, 0.5, bounds.z1 - bounds.z0, COLORS.ground, 0.3), cx, -0.25, (bounds.z0 + bounds.z1) / 2));
  const floorW = bounds.x1 - 0.4 - FLOOR_X0;
  scene.add(at(rbox(floorW, 0.16, IN_Z - OUT_Z + 3.0, COLORS.cream, 0.1), FLOOR_X0 + floorW / 2, 0.08, (IN_Z + OUT_Z) / 2));
  const zone = routerZone(placed);
  scene.add(at(rbox(zone.x1 - zone.x0, 0.06, 2.8, 0xe6e1f7, 0.05), (zone.x0 + zone.x1) / 2, 0.19, IN_Z));
  const roadX0 = HOUSE_POS.x + 1.3;
  scene.add(at(rbox(FLOOR_X0 - roadX0 + 0.2, 0.08, 1.6, COLORS.road, 0.04), (roadX0 + FLOOR_X0) / 2, 0.04, AISLE_Z));
  for (let x = roadX0 + 0.6; x < FLOOR_X0 - 0.4; x += 1.4) scene.add(at(rbox(0.7, 0.1, 0.14, COLORS.cream, 0.04), x, 0.07, AISLE_Z));

  const { house, doorPivot, windowMat } = buildHouse();
  house.position.set(HOUSE_POS.x, 0, HOUSE_POS.z);
  scene.add(house);
  const { letter, paper, paperMat, parcel, check } = buildLetter("envelope");
  check.visible = false;
  scene.add(letter);

  const stations = new Map<string, Station>();
  for (const p of placed) {
    if (p.id === "house") continue;
    const info = stationInfo[p.id] ?? stationInfo[kindOfLayer(p.id)];
    if (!info) continue;
    const prop = propFor(info.kind);
    prop.group.position.set(p.x, 0.16, p.z);
    // The back row faces the aisle too, so its props turn around.
    if (p.row === "out") prop.group.rotation.y = Math.PI;
    scene.add(prop.group);
    prop.group.updateMatrixWorld(true);
    const dock = prop.dock.clone().applyMatrix4(prop.group.matrixWorld);
    stations.set(p.id, { placed: p, prop, dock, origin: info.origin });
  }
  const houseDock = new THREE.Vector3(HOUSE_POS.x + 1.9, 1.2, HOUSE_POS.z);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  const dir = new THREE.Vector3(0.16, 0.95, 1.25).normalize();
  let size = { w: 1, h: 1 };

  const fit = () => {
    camera.position.copy(dir.clone().multiplyScalar(100));
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    let minR = Infinity, maxR = -Infinity, minU = Infinity, maxU = -Infinity;
    for (const x of [bounds.x0, bounds.x1]) for (const y of [-0.3, 3.4]) for (const z of [bounds.z0, bounds.z1]) {
      const p = new THREE.Vector3(x, y, z);
      minR = Math.min(minR, p.dot(right)); maxR = Math.max(maxR, p.dot(right));
      minU = Math.min(minU, p.dot(up)); maxU = Math.max(maxU, p.dot(up));
    }
    return { right, up, minR, maxR, minU, maxU };
  };
  const frame = fit();

  const place = (focus: THREE.Vector3) => {
    const aspect = size.w / size.h;
    const { right, up, minR, maxR, minU, maxU } = frame;
    let height = Math.max(maxU - minU, (maxR - minR) / aspect) / 0.94;
    let centerR = (minR + maxR) / 2;
    const narrow = aspect < 1.7;
    if (narrow) {
      // On a phone the whole board is too small: zoom in and follow the letter along the row.
      height = ((maxU - minU) / 0.94) * 1.3;
      const halfW = (height * aspect) / 2;
      const target = Math.min(Math.max(focus.dot(right), minR + halfW), maxR - halfW);
      centerR = target;
    }
    // On a phone the labels hang below the front row, so the board sits higher in the frame.
    const centerU = (minU + maxU) / 2 - (narrow ? height * 0.14 : 0);
    const center = right.clone().multiplyScalar(centerR).add(up.clone().multiplyScalar(centerU));
    camera.left = (-height * aspect) / 2;
    camera.right = (height * aspect) / 2;
    camera.top = height / 2;
    camera.bottom = -height / 2;
    camera.position.copy(center.clone().add(dir.clone().multiplyScalar(100)));
    camera.lookAt(center);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  };

  const dockOf = (id: string) => (id === "house" ? houseDock : stations.get(id)?.dock ?? houseDock);
  const pathBetween = (from: string, to: string): THREE.Vector3[] => {
    const a = dockOf(from);
    const b = dockOf(to);
    if (from === to) return [a, a];
    return [a, new THREE.Vector3(a.x, TRAVEL_Y, AISLE_Z), new THREE.Vector3(b.x, TRAVEL_Y, AISLE_Z), b];
  };

  const render = ({ ticks, index, frac }: Pose) => {
    const tick = ticks[index];
    if (!tick) return;
    const prev = index > 0 ? ticks[index - 1]! : null;
    const travel = ease(ramp(frac, 0, 0.5));
    const k = ramp(frac, 0.5, 0.5);
    const done = new Set<string>();
    const skipped = new Set<string>();
    for (let i = 0; i < index; i += 1) {
      const t = ticks[i]!;
      if (t.skipped) skipped.add(t.at);
      else if (t.action) done.add(t.at);
    }
    const errorAt = ticks.findIndex((t) => t.phase === "error");
    const errorStation = errorAt > 0 ? ticks[errorAt - 1]!.at : null;
    const erroredNow = errorAt >= 0 && errorAt <= index;

    for (const [id, station] of stations) {
      const current = id === tick.at;
      const kNow = current && tick.action && !tick.skipped ? k : done.has(id) ? 1 : 0;
      station.prop.act(kNow);
      const base = skipped.has(id) || (current && tick.skipped) ? 0xaab2bd : ORIGIN_COLORS[station.origin];
      const lit = current ? (tick.skipped ? 0.25 : 1) : 0;
      if (erroredNow && id === errorStation) setGlow(station.prop.plateMat, base, ERROR_RED, 1, 0.6);
      else setGlow(station.prop.plateMat, base, COLORS.accentLight, lit, 0.55);
    }

    const from = prev ? prev.at : "house";
    const points = pathBetween(from, tick.at);
    const pos = along(points, travel, 0.6);
    if (from === tick.at) pos.y += Math.sin(Math.min(frac * 2, 1) * Math.PI) * 0.35;
    if (tick.skipped) pos.y += Math.sin(ramp(frac, 0.4, 0.6) * Math.PI) * 0.5;
    const look = frac >= 0.5 || !prev ? tick : prev;
    const home = tick.at === "house" && index === ticks.length - 1 && index > 0;
    const shrink = home ? 1 - ease(ramp(frac, 0.6, 0.35)) : index === 0 ? easeOutBack(ramp(frac, 0, 0.5)) : 1;
    letter.position.copy(pos);
    // The letter lies back while it waits at a desk, so its face points up at the camera.
    const resting = ease(ramp(frac, 0.35, 0.2));
    letter.rotation.set(from === tick.at ? LETTER_TILT : LETTER_TILT * (prev ? 1 : resting), 0, 0);
    letter.scale.setScalar(Math.max(LETTER_SCALE * shrink, 0.001));
    letter.visible = shrink > 0.02;
    parcel.visible = look.traveller === "parcel";
    paper.visible = !parcel.visible;
    paperMat.color.set(look.traveller === "error" ? ERROR_RED : 0xffffff);

    const doorOpen = (index === 0 ? ramp(frac, 0, 0.3) : 0) + (home ? ramp(frac, 0.3, 0.3) : 0);
    doorPivot.rotation.y = -Math.min(doorOpen, 1) * 1.5;
    setGlow(windowMat, COLORS.glass, COLORS.bulbOn, home ? ease(ramp(frac, 0.8, 0.2)) : 0, 0.8);

    place(pos);
    renderer.render(scene, camera);
  };

  const resize = (width: number, height: number) => {
    size = { w: Math.max(width, 1), h: Math.max(height, 1) };
    renderer.setSize(size.w, size.h, false);
  };

  const labels = (): LabelPos[] => {
    const out: LabelPos[] = [];
    const project = (p: THREE.Vector3) => {
      const v = p.clone().project(camera);
      return { x: (v.x * 0.5 + 0.5) * size.w, y: (-v.y * 0.5 + 0.5) * size.h };
    };
    const push = (id: string, world: THREE.Vector3, side: LabelPos["side"], dy = 0) => {
      const s = project(world);
      s.y += dy;
      out.push({ id, x: s.x, y: s.y, side, visible: s.x > -40 && s.x < size.w + 40 && s.y > 0 && s.y < size.h });
    };
    push("house", new THREE.Vector3(HOUSE_POS.x, 3.9, HOUSE_POS.z), "above");
    for (const [id, station] of stations) {
      const { x, z, row } = station.placed;
      if (row === "out") push(id, new THREE.Vector3(x, 3.2, z - 0.4), "above");
      // Neighbours in the front row alternate between two lines so their names never overlap.
      else push(id, new THREE.Vector3(x, 0.1, z + 1.0), "below", Math.round(x / GAP) % 2 === 1 ? 30 : 0);
    }
    return out;
  };

  const dispose = () => {
    scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material;
      if (Array.isArray(material)) material.forEach((m) => m.dispose());
      else material?.dispose();
    });
    renderer.dispose();
  };

  return { render, resize, labels, dispose };
}
