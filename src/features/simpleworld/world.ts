import * as THREE from "three";
import type { SimpleScene } from "@/contracts";
import { arrowForStep, ballPoint, cameraFrame, isLaneArrow, layoutScene, type Arrow } from "./layout";
import { kindLook } from "./kinds";

const FLOOR_COLOR = "#f3efe7";
const GRID_COLOR = "#e7e1d6";
const IDLE_MIX = "#e4e0d8";
const ARROW_CURRENT = "#4b5563";
const ARROW_IDLE = "#dcd7ce";
const BALL_COLOR = "#f08a4b";
const ACTIVE_SCALE = 1.08;
const BALL_RADIUS = 0.32;
const CAMERA_DISTANCE = 40;
const CAMERA_TARGET_Y = 0.5;
const LANDSCAPE_WIDTH = 15.5;
const PORTRAIT_WIDTH = 9.5;
const EASE_SECONDS = 0.12;
export const WORLD_EASE_SECONDS = EASE_SECONDS;
const CAM_DIR = new THREE.Vector3(0.1, 0.8, 0.62).normalize();

export type WorldLabel = { id: string; x: number; y: number };

export type SimpleWorldHandle = {
  show: (stepIndex: number, t: number, camera?: { centerX: number; width: number }) => void;
  resize: (width?: number, height?: number) => void;
  labels: () => WorldLabel[];
  badges: () => WorldLabel[];
  ballPos: () => { x: number; y: number };
  canvas: () => HTMLCanvasElement;
  dispose: () => void;
};

export type SimpleWorldOptions = {
  pixelRatio?: number;
  preserveDrawingBuffer?: boolean;
  width?: number;
  height?: number;
};

type StationView = {
  id: string;
  x: number;
  top: number;
  group: THREE.Group;
  main: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial | null;
  ring: THREE.Mesh;
};

type ArrowView = { arrow: Arrow; group: THREE.Group; material: THREE.MeshStandardMaterial };

function mat(color: THREE.ColorRepresentation, roughness = 0.85): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
}

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const out = new THREE.Mesh(geometry, material);
  out.position.set(x, y, z);
  return out;
}

function paleColor(color: string): THREE.Color {
  return new THREE.Color(color).lerp(new THREE.Color(IDLE_MIX), 0.65);
}

function buildFigure(kind: string, color: string): { group: THREE.Group; top: number; main: THREE.MeshStandardMaterial; accent: THREE.MeshStandardMaterial } {
  const main = mat(color);
  const accent = mat(new THREE.Color(color).multiplyScalar(0.55));
  const group = new THREE.Group();
  switch (kindLook(kind).figure) {
    case "person": {
      group.add(mesh(new THREE.SphereGeometry(0.8, 32, 24), main, 0, 0.8, 0));
      return { group, top: 1.6, main, accent };
    }
    case "entry": {
      group.add(mesh(new THREE.BoxGeometry(1.2, 2.0, 0.35), main, 0, 1.0, 0));
      group.add(mesh(new THREE.SphereGeometry(0.06, 16, 12), accent, 0.35, 1.0, 0.2));
      return { group, top: 2.0, main, accent };
    }
    case "router": {
      group.add(mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 16), main, 0, 1.1, 0));
      const boardGeometry = new THREE.BoxGeometry(1.1, 0.32, 0.08);
      const upper = mesh(boardGeometry, main, 0, 1.7, 0);
      upper.rotation.y = -0.5;
      const lower = mesh(boardGeometry, main, 0, 1.15, 0);
      lower.rotation.y = 0.5;
      group.add(upper, lower);
      return { group, top: 2.2, main, accent };
    }
    case "checker": {
      const postGeometry = new THREE.BoxGeometry(0.25, 1.4, 0.25);
      group.add(mesh(postGeometry, main, -0.7, 0.7, 0));
      group.add(mesh(postGeometry, main, 0.7, 0.7, 0));
      group.add(mesh(new THREE.BoxGeometry(1.8, 0.2, 0.2), main, 0, 1.5, 0));
      return { group, top: 1.6, main, accent };
    }
    case "worker": {
      group.add(mesh(new THREE.BoxGeometry(0.9, 0.25, 0.9), accent, 0, 0.125, 0));
      const face = new THREE.Group();
      const disc = mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.35, 40), main, 0, 0, 0);
      disc.rotation.x = Math.PI / 2;
      face.add(disc);
      const toothGeometry = new THREE.BoxGeometry(0.22, 0.22, 0.4);
      for (let index = 0; index < 8; index += 1) {
        const angle = (index / 8) * Math.PI * 2;
        face.add(mesh(toothGeometry, main, Math.cos(angle) * 0.75, Math.sin(angle) * 0.75, 0));
      }
      const hub = mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.45, 20), accent, 0, 0, 0);
      hub.rotation.x = Math.PI / 2;
      face.add(hub);
      face.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), CAM_DIR);
      face.position.y = 1.05;
      group.add(face);
      return { group, top: 1.9, main, accent };
    }
    case "helper": {
      group.add(mesh(new THREE.BoxGeometry(1.6, 0.8, 0.9), main, 0, 0.4, 0));
      const postGeometry = new THREE.BoxGeometry(0.08, 0.25, 0.08);
      group.add(mesh(postGeometry, accent, -0.5, 0.92, 0));
      group.add(mesh(postGeometry, accent, 0.5, 0.92, 0));
      group.add(mesh(new THREE.BoxGeometry(1.1, 0.08, 0.08), accent, 0, 1.05, 0));
      return { group, top: 1.1, main, accent };
    }
    case "storage": {
      group.add(mesh(new THREE.CylinderGeometry(0.8, 0.8, 1.4, 40), main, 0, 0.7, 0));
      const ringGeometry = new THREE.TorusGeometry(0.82, 0.035, 12, 48);
      for (const y of [0.45, 1.05]) {
        const ring = mesh(ringGeometry, accent, 0, y, 0);
        ring.rotation.x = Math.PI / 2;
        group.add(ring);
      }
      return { group, top: 1.4, main, accent };
    }
    case "package": {
      group.add(mesh(new THREE.BoxGeometry(1.2, 0.45, 1.2), main, 0, 0.225, 0));
      const tabGeometry = new THREE.CylinderGeometry(0.28, 0.28, 0.45, 24);
      group.add(mesh(tabGeometry, accent, 0, 0.225, -0.6));
      group.add(mesh(tabGeometry, accent, 0.6, 0.225, 0));
      return { group, top: 0.6, main, accent };
    }
    case "answer": {
      group.add(mesh(new THREE.BoxGeometry(1.4, 0.8, 1.0), main, 0, 0.4, 0));
      group.add(mesh(new THREE.BoxGeometry(1.4, 0.06, 0.16), accent, 0, 0.83, 0));
      group.add(mesh(new THREE.BoxGeometry(0.16, 0.06, 1.0), accent, 0, 0.83, 0));
      return { group, top: 0.9, main, accent };
    }
    default: {
      group.add(mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), main, 0, 0.7, 0));
      return { group, top: 1.4, main, accent };
    }
  }
}

export function createSimpleWorld(canvas: HTMLCanvasElement, scene: SimpleScene, options: SimpleWorldOptions = {}): SimpleWorldHandle {
  const layout = layoutScene(scene);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    preserveDrawingBuffer: options.preserveDrawingBuffer ?? false,
  });
  renderer.setPixelRatio(options.pixelRatio ?? Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(FLOOR_COLOR, 1);

  const world = new THREE.Scene();
  world.background = new THREE.Color(FLOOR_COLOR);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const camDir = CAM_DIR.clone();

  world.add(new THREE.HemisphereLight(0xffffff, 0xd6d0c4, 1.3));
  const sun = new THREE.DirectionalLight(0xfff8ee, 1.6);
  sun.position.set(-5, 10, 8);
  world.add(sun);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshBasicMaterial({ color: FLOOR_COLOR }),
  );
  floor.rotation.x = -Math.PI / 2;
  world.add(floor);

  const grid = new THREE.GridHelper(200, 100, GRID_COLOR, GRID_COLOR);
  grid.position.y = 0.006;
  grid.material.depthWrite = false;
  world.add(grid);

  const stationsById = new Map<string, StationView>();
  const stationViews: StationView[] = [];
  layout.stations.forEach((placed) => {
    const info = scene.stations.find((entry) => entry.id === placed.id);
    if (!info) return;
    const look = kindLook(info.kind);
    const { group, top, main, accent } = buildFigure(info.kind, look.color);
    group.position.set(placed.x, 0, placed.z);

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1.08, 32),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.06, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.008;
    group.add(shadow);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.02, 1.24, 48),
      new THREE.MeshBasicMaterial({ color: look.color, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    ring.visible = false;
    group.add(ring);

    world.add(group);
    const view: StationView = { id: placed.id, x: placed.x, top, group, main, accent, ring };
    stationsById.set(placed.id, view);
    stationViews.push(view);
  });

  const headLength = 0.42;
  const shaftGeo = new THREE.BoxGeometry(1, 0.06, 0.18);
  const headGeo = new THREE.ConeGeometry(0.22, headLength, 16).rotateZ(-Math.PI / 2);
  const arrowViews: ArrowView[] = [];
  for (const arrow of layout.arrows) {
    const material = new THREE.MeshStandardMaterial({ color: ARROW_IDLE, roughness: 0.9, metalness: 0 });
    const group = new THREE.Group();
    const points = arrow.points.map((point) => new THREE.Vector3(point.x, point.y, point.z));
    const segments: Array<{ a: THREE.Vector3; b: THREE.Vector3 }> = [];
    for (let index = 0; index < points.length - 1; index += 1) {
      const a = points[index]!;
      const b = points[index + 1]!;
      if (Math.hypot(b.x - a.x, b.z - a.z) < 1e-6) continue;
      segments.push({ a, b });
    }
    segments.forEach(({ a, b }, index) => {
      const dir = new THREE.Vector3(b.x - a.x, 0, b.z - a.z);
      const length = dir.length();
      dir.normalize();
      const isLast = index === segments.length - 1;
      const shaftLength = isLast ? Math.max(0, length - headLength) : length;
      if (shaftLength > 0.001) {
        const shaft = new THREE.Mesh(shaftGeo, material);
        shaft.scale.x = shaftLength;
        shaft.position.set(a.x + dir.x * (shaftLength / 2), 0.06, a.z + dir.z * (shaftLength / 2));
        shaft.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
        group.add(shaft);
      }
      if (isLast) {
        const head = new THREE.Mesh(headGeo, material);
        head.position.set(b.x - dir.x * (headLength / 2), 0.07, b.z - dir.z * (headLength / 2));
        head.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
        group.add(head);
      }
    });
    world.add(group);
    arrowViews.push({ arrow, group, material });
  }

  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_RADIUS, 32, 24),
    new THREE.MeshStandardMaterial({ color: BALL_COLOR, roughness: 0.65, metalness: 0 }),
  );
  world.add(ball);

  const size = { w: 1, h: 1 };
  let baseWidth = PORTRAIT_WIDTH;
  let camCenterX: number | null = null;
  let camWidth: number | null = null;
  let lastTime = 0;
  let currentStep = 0;
  let currentT = 1;
  let cameraOverride: { centerX: number; width: number } | null = null;

  const idlePalette = new Map<StationView, { main: THREE.Color; accent: THREE.Color }>();
  for (const view of stationViews) {
    const info = scene.stations.find((entry) => entry.id === view.id);
    const look = kindLook(info?.kind ?? "");
    const idle = paleColor(look.color);
    idlePalette.set(view, { main: idle, accent: idle.clone().multiplyScalar(0.8) });
  }

  const apply = () => {
    const step = scene.steps[currentStep] ?? scene.steps[0]!;
    const arrow = arrowForStep(layout, currentStep);
    const activeLook = kindLook(scene.stations.find((entry) => entry.id === step.station)?.kind ?? "");
    const activeMain = new THREE.Color(activeLook.color);
    const activeAccent = activeMain.clone().multiplyScalar(0.55);
    for (const view of stationViews) {
      const active = view.id === step.station;
      const idle = idlePalette.get(view)!;
      view.main.color.copy(active ? activeMain : idle.main);
      if (view.accent) view.accent.color.copy(active ? activeAccent : idle.accent);
      view.group.scale.setScalar(active ? ACTIVE_SCALE : 1);
      view.ring.visible = active;
    }
    for (const view of arrowViews) {
      const current = view.arrow === arrow;
      view.material.color.set(current ? ARROW_CURRENT : ARROW_IDLE);
      view.group.visible = isLaneArrow(view.arrow) ? current : true;
    }
    const target = stationsById.get(step.station);
    if (target) {
      if (currentStep <= 0 || currentT >= 1 || !arrow) {
        ball.position.set(target.x, target.top * ACTIVE_SCALE + BALL_RADIUS, 0);
      } else {
        const point = ballPoint(arrow, currentT);
        ball.position.set(point.x, point.y, point.z);
      }
    }

    const frame = cameraFrame(layout, currentStep, baseWidth);
    if (cameraOverride) {
      camCenterX = cameraOverride.centerX;
      camWidth = cameraOverride.width;
    } else {
      const now = performance.now();
      const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.1) : 0;
      lastTime = now;
      const reduced = typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced || camCenterX === null || camWidth === null) {
        camCenterX = frame.centerX;
        camWidth = frame.width;
      } else if (dt > 0) {
        const k = 1 - Math.exp(-dt / EASE_SECONDS);
        camCenterX += (frame.centerX - camCenterX) * k;
        camWidth += (frame.width - camWidth) * k;
      }
    }
    const aspect = size.w / size.h;
    const halfWidth = camWidth / 2;
    const halfHeight = halfWidth / aspect;
    camera.left = -halfWidth;
    camera.right = halfWidth;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    const look = new THREE.Vector3(camCenterX, CAMERA_TARGET_Y, 0);
    camera.position.copy(look).addScaledVector(camDir, CAMERA_DISTANCE);
    camera.lookAt(look);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    renderer.render(world, camera);
  };

  const project = (point: THREE.Vector3): { x: number; y: number } => {
    const v = point.clone().project(camera);
    return { x: (v.x * 0.5 + 0.5) * size.w, y: (-v.y * 0.5 + 0.5) * size.h };
  };

  const show = (stepIndex: number, t: number, camera?: { centerX: number; width: number }) => {
    currentStep = Math.max(0, Math.min(scene.steps.length - 1, Math.floor(stepIndex)));
    currentT = Math.max(0, Math.min(1, t));
    cameraOverride = camera ?? null;
    apply();
  };

  const resize = (width?: number, height?: number) => {
    const w = Math.max(1, width ?? canvas.clientWidth ?? 1);
    const h = Math.max(1, height ?? canvas.clientHeight ?? 1);
    size.w = w;
    size.h = h;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    baseWidth = aspect >= 1.3 ? LANDSCAPE_WIDTH : PORTRAIT_WIDTH;
    if (width === undefined || cameraOverride) apply();
  };

  const labels = (): WorldLabel[] => {
    const out: WorldLabel[] = [];
    for (const view of stationViews) {
      const point = project(new THREE.Vector3(view.x, 0, 0.95));
      out.push({ id: view.id, ...point });
    }
    return out;
  };

  const badges = (): WorldLabel[] => {
    const out: WorldLabel[] = [];
    for (const view of stationViews) {
      const point = project(new THREE.Vector3(view.x + 1.05, view.top + 0.1, 0));
      out.push({ id: view.id, ...point });
    }
    return out;
  };

  const ballPos = () => project(ball.position.clone().add(new THREE.Vector3(0, BALL_RADIUS + 0.15, 0)));

  const canvasEl = () => canvas;

  const dispose = () => {
    shaftGeo.dispose();
    headGeo.dispose();
    world.traverse((object) => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material;
      if (Array.isArray(material)) material.forEach((item) => item.dispose());
      else material?.dispose();
    });
    renderer.dispose();
  };

  resize(options.width, options.height);
  return { show, resize, labels, badges, ballPos, canvas: canvasEl, dispose };
}
