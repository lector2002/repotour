import * as THREE from "three";
import type { SimpleScene, SimpleShape } from "@/contracts";
import { arrowForStep, ballPoint, isLaneArrow, layoutScene, type Arrow } from "./layout";

const FLOOR_COLOR = "#f3efe7";
const GRID_COLOR = "#e7e1d6";
const STATION_COLORS = ["#8fb8de", "#9fcca0", "#e8c88f", "#e3a9a2", "#b9add9", "#8fcfc4"];
const IDLE_COLOR = "#d4d0c8";
const ARROW_CURRENT = "#4b5563";
const ARROW_IDLE = "#dcd7ce";
const BALL_COLOR = "#f08a4b";
const ACTIVE_SCALE = 1.08;
const BALL_RADIUS = 0.32;
const CAMERA_DISTANCE = 40;
const CAMERA_TARGET_Y = 0.5;
const LANDSCAPE_WIDTH = 15.5;
const PORTRAIT_WIDTH = 9.5;

export type WorldLabel = { id: string; x: number; y: number };

export type SimpleWorldHandle = {
  show: (stepIndex: number, t: number) => void;
  resize: (width?: number, height?: number) => void;
  labels: () => WorldLabel[];
  dispose: () => void;
};

type StationView = {
  id: string;
  x: number;
  color: string;
  top: number;
  group: THREE.Group;
  material: THREE.MeshStandardMaterial;
  ring: THREE.Mesh;
};

type ArrowView = { arrow: Arrow; group: THREE.Group; material: THREE.MeshStandardMaterial };

function stationGeometry(shape: SimpleShape): { geometry: THREE.BufferGeometry; y: number; top: number } {
  if (shape === "sphere") return { geometry: new THREE.SphereGeometry(0.8, 32, 24), y: 0.8, top: 1.6 };
  if (shape === "cylinder") return { geometry: new THREE.CylinderGeometry(0.8, 0.8, 1.4, 40), y: 0.7, top: 1.4 };
  return { geometry: new THREE.BoxGeometry(1.6, 1.2, 1.6), y: 0.6, top: 1.2 };
}

export function createSimpleWorld(canvas: HTMLCanvasElement, scene: SimpleScene): SimpleWorldHandle {
  const layout = layoutScene(scene);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(FLOOR_COLOR, 1);

  const world = new THREE.Scene();
  world.background = new THREE.Color(FLOOR_COLOR);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const camDir = new THREE.Vector3(0.1, 0.8, 0.62).normalize();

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
  layout.stations.forEach((placed, order) => {
    const info = scene.stations.find((entry) => entry.id === placed.id);
    if (!info) return;
    const color = STATION_COLORS[order % STATION_COLORS.length]!;
    const group = new THREE.Group();
    group.position.set(placed.x, 0, placed.z);
    const material = new THREE.MeshStandardMaterial({ color: IDLE_COLOR, roughness: 0.9, metalness: 0 });
    const { geometry, y, top } = stationGeometry(info.shape);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    group.add(mesh);

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1.08, 32),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.06, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.008;
    group.add(shadow);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.02, 1.24, 48),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    ring.visible = false;
    group.add(ring);

    world.add(group);
    const view: StationView = { id: placed.id, x: placed.x, color, top, group, material, ring };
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
  let camX: number | null = null;
  let lastTime = 0;
  let currentStep = 0;
  let currentT = 1;

  const apply = () => {
    const step = scene.steps[currentStep] ?? scene.steps[0]!;
    const arrow = arrowForStep(layout, currentStep);
    for (const view of stationViews) {
      const active = view.id === step.station;
      view.material.color.set(active ? view.color : IDLE_COLOR);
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
      const now = performance.now();
      const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.1) : 0;
      lastTime = now;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (camX === null || reduced) camX = target.x;
      else if (dt > 0) camX += (target.x - camX) * (1 - Math.exp(-dt / 0.12));
      const look = new THREE.Vector3(camX, CAMERA_TARGET_Y, 0);
      camera.position.copy(look).addScaledVector(camDir, CAMERA_DISTANCE);
      camera.lookAt(look);
      camera.updateMatrixWorld(true);
    }
    renderer.render(world, camera);
  };

  const show = (stepIndex: number, t: number) => {
    currentStep = Math.max(0, Math.min(scene.steps.length - 1, Math.floor(stepIndex)));
    currentT = Math.max(0, Math.min(1, t));
    apply();
  };

  const resize = (width?: number, height?: number) => {
    const w = Math.max(1, width ?? canvas.clientWidth ?? 1);
    const h = Math.max(1, height ?? canvas.clientHeight ?? 1);
    size.w = w;
    size.h = h;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    const viewWidth = aspect >= 1.3 ? LANDSCAPE_WIDTH : PORTRAIT_WIDTH;
    const halfWidth = viewWidth / 2;
    const halfHeight = halfWidth / aspect;
    camera.left = -halfWidth;
    camera.right = halfWidth;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    apply();
  };

  const labels = (): WorldLabel[] => {
    const out: WorldLabel[] = [];
    for (const view of stationViews) {
      const point = new THREE.Vector3(view.x, 0, 0.95).project(camera);
      out.push({
        id: view.id,
        x: (point.x * 0.5 + 0.5) * size.w,
        y: (-point.y * 0.5 + 0.5) * size.h,
      });
    }
    return out;
  };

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

  resize();
  return { show, resize, labels, dispose };
}
