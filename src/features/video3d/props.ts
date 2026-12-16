import * as THREE from "three";
import type { ActorIcon } from "@/contracts";
import { ACCENT, GRAPHITE, PATH_COLOR, WARM_WHITE } from "./world";
import { pathSampleAt, type Vec3 } from "./layout3d";

export type PathProps = {
  strip: THREE.Mesh;
  dashes: { mesh: THREE.Mesh; fraction: number }[];
  setLit: (fraction: number | null) => void;
  setDraw: (fraction: number | null) => void;
};

const DASH_SPACING = 0.62;

function ribbonGeometry(points: Vec3[], width: number): THREE.BufferGeometry {
  const vertices: number[] = [];
  const indices: number[] = [];
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index]!;
    const next = points[Math.min(index + 1, points.length - 1)]!;
    const prev = points[Math.max(index - 1, 0)]!;
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const px = -dz / len;
    const pz = dx / len;
    vertices.push(point.x - px * width, 0.02, point.z - pz * width);
    vertices.push(point.x + px * width, 0.02, point.z + pz * width);
    if (index < points.length - 1) {
      const base = index * 2;
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function buildPath(pathPoints: Vec3[]): PathProps {
  const strip = new THREE.Mesh(
    ribbonGeometry(pathPoints, 0.35),
    new THREE.MeshLambertMaterial({ color: PATH_COLOR }),
  );
  strip.receiveShadow = false;

  const dashes: { mesh: THREE.Mesh; fraction: number }[] = [];
  if (pathPoints.length > 1) {
    let carry = 0;
    const total = pathPoints.length - 1;
    for (let index = 0; index < total; index += 1) {
      const a = pathPoints[index]!;
      const b = pathPoints[index + 1]!;
      const span = Math.hypot(b.x - a.x, b.z - a.z);
      const angle = Math.atan2(b.x - a.x, b.z - a.z);
      let d = carry;
      for (; d < span; d += DASH_SPACING) {
        const x = a.x + ((b.x - a.x) * d) / span;
        const z = a.z + ((b.z - a.z) * d) / span;
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 0.03, 0.34),
          new THREE.MeshLambertMaterial({ color: GRAPHITE }),
        );
        mesh.position.set(x, 0.045, z);
        mesh.rotation.y = angle;
        dashes.push({ mesh, fraction: (index + d / span) / total });
      }
      carry = d - span;
    }
  }

  const lit = new THREE.Color(ACCENT);
  const setLit = (fraction: number | null): void => {
    for (const dash of dashes) {
      const material = dash.mesh.material as THREE.MeshLambertMaterial;
      if (fraction !== null && dash.fraction <= fraction + 0.005) {
        material.color.setHex(GRAPHITE);
        material.emissive.copy(lit);
        material.emissiveIntensity = 0.9;
      } else {
        material.color.setHex(GRAPHITE);
        material.emissiveIntensity = 0;
      }
    }
  };
  const indexCount = strip.geometry.getIndex()?.count ?? 0;
  const setDraw = (fraction: number | null): void => {
    if (fraction === null) {
      strip.geometry.setDrawRange(0, indexCount);
      for (const dash of dashes) dash.mesh.visible = true;
      return;
    }
    const clamped = Math.min(Math.max(fraction, 0), 1);
    strip.geometry.setDrawRange(0, Math.floor((indexCount * clamped) / 6) * 6);
    for (const dash of dashes) dash.mesh.visible = dash.fraction <= clamped + 0.005;
  };
  return { strip, dashes, setLit, setDraw };
}

export type PacketProps = {
  group: THREE.Group;
  trail: THREE.Mesh[];
  trailVisible: (on: boolean) => void;
};

export function buildPacket(): PacketProps {
  const group = new THREE.Group();
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.34, 20, 16),
    new THREE.MeshLambertMaterial({ color: ACCENT, emissive: new THREE.Color(ACCENT), emissiveIntensity: 1 }),
  );
  sphere.position.y = 0.6;
  const light = new THREE.PointLight(ACCENT, 20, 10, 1.6);
  light.position.y = 1.0;
  const trail: THREE.Mesh[] = [];
  for (let index = 0; index < 6; index += 1) {
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.15 - index * 0.014, 10, 8),
      new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.75 - index * 0.11 }),
    );
    dot.visible = false;
    trail.push(dot);
    group.add(dot);
  }
  group.add(sphere, light);
  const trailVisible = (on: boolean): void => {
    for (const dot of trail) dot.visible = on;
  };
  return { group, trail, trailVisible };
}

export function placePacket(props: PacketProps, pathPoints: Vec3[], fraction: number, withTrail: boolean): void {
  const anchor = pathSampleAt(pathPoints, fraction).position;
  props.group.position.set(anchor.x, 0, anchor.z);
  for (let index = 0; index < props.trail.length; index += 1) {
    const dot = props.trail[index]!;
    const backFraction = fraction - (index + 1) * 0.014;
    const back = pathSampleAt(pathPoints, Math.max(backFraction, 0)).position;
    dot.position.set(back.x - anchor.x, 0.6, back.z - anchor.z);
    dot.visible = withTrail && backFraction > 0;
  }
  props.trailVisible(withTrail);
}

export type StoryProps = {
  group: THREE.Group;
  actor: THREE.Group;
  building: THREE.Group;
  from: Vec3;
  to: Vec3;
};

function buildActor(icon: ActorIcon): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: WARM_WHITE, flatShading: true });
  if (icon === "person") {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 1.5, 4, 14), bodyMat);
    body.position.y = 1.35;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 14), bodyMat);
    head.position.y = 2.75;
    head.castShadow = true;
    group.add(body, head);
  } else {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 0.4, 16), new THREE.MeshLambertMaterial({ color: GRAPHITE, flatShading: true }));
    plinth.position.y = 0.2;
    plinth.castShadow = true;
    const device = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.5, 0.2), bodyMat);
    device.position.y = 1.7;
    device.rotation.x = -0.12;
    device.castShadow = true;
    group.add(plinth, device);
  }
  return group;
}

export function buildStorySet(actorPos: Vec3, buildingPos: Vec3, actorIcon: ActorIcon): StoryProps {
  const group = new THREE.Group();
  const actor = buildActor(actorIcon);
  actor.position.set(actorPos.x, 0, actorPos.z);
  const building = new THREE.Group();
  const baseMat = new THREE.MeshLambertMaterial({ color: WARM_WHITE, flatShading: true });
  const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.6, 3.0), baseMat);
  base.position.y = 1.3;
  base.castShadow = true;
  base.receiveShadow = true;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.4, 3.3), new THREE.MeshLambertMaterial({ color: GRAPHITE, flatShading: true }));
  roof.position.y = 2.8;
  roof.castShadow = true;
  building.add(base, roof);
  building.position.set(buildingPos.x, 0, buildingPos.z);
  group.add(actor, building);
  return { group, actor, building, from: { ...actorPos, y: 1.2 }, to: { ...buildingPos, y: 1.6 } };
}
