import * as THREE from "three";
import type { VideoIcon } from "@/contracts";
import { kindForIcon, type PartKind } from "./kind";
import { ACCENT, GRAPHITE, WARM_WHITE } from "./world";

export type PartObject = {
  kind: PartKind;
  group: THREE.Group;
  react: (value: number) => void;
  setDim: (factor: number) => void;
};

type Reaction = {
  tops: THREE.MeshLambertMaterial[];
  spinners: { mesh: THREE.Object3D; axis: "x" | "y" | "z"; speed: number }[];
  movers: { mesh: THREE.Object3D; fromY: number; toY: number }[];
  flippers: { mesh: THREE.Object3D; baseAngle: number }[];
  risers: { mesh: THREE.Object3D; fromY: number; toY: number }[];
  launch?: THREE.Object3D;
};

function emptyReaction(): Reaction {
  return { tops: [], spinners: [], movers: [], flippers: [], risers: [] };
}

function mat(color: number): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color, flatShading: true });
}

function box(w: number, h: number, d: number, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cyl(rt: number, rb: number, h: number, material: THREE.Material, seg = 20): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function torus(r: number, tube: number, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 12, 32), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cone(r: number, h: number, material: THREE.Material, seg = 20): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function base(w: number, d: number): THREE.Mesh {
  const mesh = box(w + 0.4, 0.3, d + 0.4, mat(GRAPHITE));
  mesh.position.y = 0.15;
  return mesh;
}

function buildEntry(): { group: THREE.Group; reaction: Reaction } {
  const group = new THREE.Group();
  group.add(base(2.2, 1.8));
  const stepMat = mat(WARM_WHITE);
  const left = box(0.45, 2.1, 0.45, stepMat);
  left.position.set(-0.85, 1.35, 0);
  const right = box(0.45, 2.1, 0.45, mat(WARM_WHITE));
  right.position.set(0.85, 1.35, 0);
  const lintel = box(2.3, 0.4, 0.55, mat(GRAPHITE));
  lintel.position.y = 2.6;
  const keystone = cone(0.3, 0.45, mat(GRAPHITE), 4);
  keystone.position.y = 3.0;
  keystone.rotation.y = Math.PI / 4;
  group.add(left, right, lintel, keystone);
  return {
    group,
    reaction: {
      ...emptyReaction(),
      tops: [stepMat],
      movers: [
        { mesh: left, fromY: 1.35, toY: 2.0 },
        { mesh: right, fromY: 1.35, toY: 2.0 },
      ],
    },
  };
}

function buildRouter(): { group: THREE.Group; reaction: Reaction } {
  const group = new THREE.Group();
  group.add(base(1.7, 1.7));
  const tower = cyl(0.55, 0.75, 2.6, mat(WARM_WHITE), 14);
  tower.position.y = 1.6;
  const cap = cone(0.68, 0.7, mat(GRAPHITE), 14);
  cap.position.y = 3.25;
  const mast = cyl(0.08, 0.08, 1.5, mat(GRAPHITE), 8);
  mast.position.set(0, 3.2, 0.55);
  group.add(tower, cap, mast);
  const signpost = new THREE.Group();
  signpost.position.set(0, 3.0, 0.6);
  const armMat = mat(GRAPHITE);
  for (let index = 0; index < 3; index += 1) {
    const holder = new THREE.Group();
    holder.rotation.y = (index - 1) * 0.85;
    const arm = box(0.85, 0.16, 0.28, armMat);
    arm.position.x = 0.55;
    holder.add(arm);
    signpost.add(holder);
  }
  group.add(signpost);
  return {
    group,
    reaction: { ...emptyReaction(), tops: [armMat], spinners: [{ mesh: signpost, axis: "y", speed: 0.5 }] },
  };
}

function buildCore(): { group: THREE.Group; reaction: Reaction } {
  const group = new THREE.Group();
  group.add(base(2.2, 2.2));
  const block = box(2.2, 1.5, 2.2, mat(WARM_WHITE));
  block.position.y = 1.05;
  const roofMat = mat(GRAPHITE);
  const roof = box(2.35, 0.25, 2.35, roofMat);
  roof.position.y = 1.9;
  const gear = new THREE.Group();
  gear.position.y = 2.35;
  const gearMat = mat(WARM_WHITE);
  const body = cyl(0.55, 0.55, 0.24, gearMat, 10);
  body.rotation.x = Math.PI / 2;
  gear.add(body);
  for (let index = 0; index < 8; index += 1) {
    const tooth = box(0.2, 0.2, 0.12, gearMat);
    const angle = (index / 8) * Math.PI * 2;
    tooth.position.set(Math.cos(angle) * 0.72, Math.sin(angle) * 0.72, 0);
    tooth.rotation.z = angle;
    gear.add(tooth);
  }
  group.add(block, roof, gear);
  return {
    group,
    reaction: { ...emptyReaction(), tops: [roofMat], spinners: [{ mesh: gear, axis: "z", speed: 1 }] },
  };
}

function buildReader(): { group: THREE.Group; reaction: Reaction } {
  const group = new THREE.Group();
  group.add(base(2.4, 1.8));
  const building = box(2.4, 1.2, 1.8, mat(WARM_WHITE));
  building.position.y = 0.9;
  const roofMat = mat(GRAPHITE);
  const roof = box(2.6, 0.3, 2.0, roofMat);
  roof.position.y = 1.65;
  const slot = box(1.7, 0.2, 0.55, mat(0x1a222d));
  slot.position.set(0, 0.62, 0.95);
  const belt = cyl(0.09, 0.09, 1.7, mat(GRAPHITE), 8);
  belt.rotation.z = Math.PI / 2;
  belt.position.set(0, 0.95, 1.35);
  const ring = torus(0.55, 0.1, mat(WARM_WHITE));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 2.1, 0);
  group.add(building, roof, slot, belt, ring);
  return {
    group,
    reaction: { ...emptyReaction(), tops: [roofMat], risers: [{ mesh: ring, fromY: 2.1, toY: 2.9 }] },
  };
}

function buildSender(): { group: THREE.Group; reaction: Reaction } {
  const group = new THREE.Group();
  group.add(base(2.0, 1.8));
  const building = box(2.0, 1.6, 1.8, mat(WARM_WHITE));
  building.position.y = 1.1;
  const roofMat = mat(GRAPHITE);
  const roof = box(2.2, 0.3, 2.0, roofMat);
  roof.position.y = 2.05;
  const armPivot = new THREE.Group();
  armPivot.position.set(0.55, 2.25, 0);
  const arm = box(1.5, 0.18, 0.18, mat(GRAPHITE));
  arm.position.x = 0.75;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), mat(ACCENT));
  tip.position.x = 1.5;
  armPivot.add(arm, tip);
  group.add(building, roof, armPivot);
  return { group, reaction: { ...emptyReaction(), tops: [roofMat], launch: armPivot } };
}

function buildView(): { group: THREE.Group; reaction: Reaction } {
  const group = new THREE.Group();
  group.add(base(2.4, 1.2));
  const legsMat = mat(GRAPHITE);
  for (const side of [-1.0, 1.0]) {
    const leg = box(0.16, 2.6, 0.16, legsMat);
    leg.position.set(side, 1.6, -0.4);
    leg.rotation.x = -0.16;
    group.add(leg);
  }
  const frameMat = mat(GRAPHITE);
  const frame = box(2.3, 0.22, 0.18, frameMat);
  frame.position.set(0, 2.7, -0.05);
  group.add(frame);
  const flippers: Reaction["flippers"] = [];
  for (let index = 0; index < 4; index += 1) {
    const holder = new THREE.Group();
    holder.position.set(0, 2.75, 0.05 + index * 0.04);
    holder.rotation.x = -0.35;
    const sheet = box(1.9, 0.09, 1.25, mat(WARM_WHITE));
    holder.add(sheet);
    group.add(holder);
    flippers.push({ mesh: holder, baseAngle: -0.35 });
  }
  return { group, reaction: { ...emptyReaction(), tops: [frameMat], flippers } };
}

function buildUtil(): { group: THREE.Group; reaction: Reaction } {
  const group = new THREE.Group();
  group.add(base(2.0, 2.0));
  const block = box(2.0, 1.3, 2.0, mat(WARM_WHITE));
  block.position.y = 0.95;
  const roofMat = mat(GRAPHITE);
  const roof = box(2.2, 0.25, 2.2, roofMat);
  roof.position.y = 1.72;
  const tool = new THREE.Group();
  tool.position.set(0.3, 1.85, 0);
  const handle = box(0.2, 1.3, 0.2, mat(GRAPHITE));
  handle.position.set(0.3, 0.6, 0);
  handle.rotation.z = -0.5;
  const head = torus(0.32, 0.12, mat(GRAPHITE));
  head.position.set(0.78, 1.1, 0);
  head.rotation.y = Math.PI / 2;
  head.rotation.z = -0.5;
  tool.add(handle, head);
  group.add(block, roof, tool);
  return {
    group,
    reaction: { ...emptyReaction(), tops: [roofMat], spinners: [{ mesh: tool, axis: "y", speed: 0.8 }] },
  };
}

function buildData(): { group: THREE.Group; reaction: Reaction } {
  const group = new THREE.Group();
  group.add(base(2.4, 2.4));
  const tops: THREE.MeshLambertMaterial[] = [];
  for (let index = 0; index < 3; index += 1) {
    const discMat = mat(index === 0 ? WARM_WHITE : GRAPHITE);
    const disc = cyl(1.1, 1.1, 0.62, discMat, 24);
    disc.position.y = 0.62 + index * 0.72;
    group.add(disc);
    if (index === 2) tops.push(discMat);
  }
  const pin = cyl(0.12, 0.12, 2.6, mat(GRAPHITE), 10);
  pin.position.y = 1.3;
  group.add(pin);
  return { group, reaction: { ...emptyReaction(), tops } };
}

function buildCli(): { group: THREE.Group; reaction: Reaction } {
  const group = new THREE.Group();
  group.add(base(0.8, 0.8));
  const stand = box(0.6, 1.1, 0.6, mat(GRAPHITE));
  stand.position.y = 0.85;
  const screen = box(2.5, 1.7, 0.22, mat(WARM_WHITE));
  screen.position.y = 2.25;
  const faceMat = mat(0x1a222d);
  const face = box(2.15, 1.35, 0.08, faceMat);
  face.position.set(0, 2.25, 0.15);
  const prompt = box(1.0, 0.14, 0.08, mat(ACCENT));
  prompt.position.set(-0.4, 2.25, 0.2);
  group.add(stand, screen, face, prompt);
  return { group, reaction: { ...emptyReaction(), tops: [faceMat] } };
}

function buildCheck(): { group: THREE.Group; reaction: Reaction } {
  const group = new THREE.Group();
  group.add(base(1.2, 1.2));
  const tower = box(1.05, 2.4, 1.05, mat(WARM_WHITE));
  tower.position.y = 1.5;
  const signMat = mat(GRAPHITE);
  const sign = box(1.7, 1.15, 0.2, signMat);
  sign.position.set(0, 3.2, 0);
  group.add(tower, sign);
  const markMat = mat(ACCENT);
  const stroke1 = box(0.55, 0.16, 0.1, markMat);
  stroke1.position.set(-0.24, 3.1, 0.15);
  stroke1.rotation.z = 0.6;
  const stroke2 = box(0.9, 0.16, 0.1, markMat);
  stroke2.position.set(0.2, 3.28, 0.15);
  stroke2.rotation.z = -0.55;
  group.add(stroke1, stroke2);
  return { group, reaction: { ...emptyReaction(), tops: [signMat] } };
}

function buildSearch(): { group: THREE.Group; reaction: Reaction } {
  const group = new THREE.Group();
  group.add(base(2.0, 1.8));
  const block = box(2.0, 1.3, 1.8, mat(WARM_WHITE));
  block.position.y = 0.95;
  const roofMat = mat(GRAPHITE);
  const roof = box(2.2, 0.25, 2.0, roofMat);
  roof.position.y = 1.72;
  const lensGroup = new THREE.Group();
  lensGroup.position.set(0, 2.6, 0);
  const lens = torus(0.62, 0.12, mat(GRAPHITE));
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), mat(0x9fd8e8));
  glass.rotation.y = Math.PI / 2;
  glass.position.x = 0.02;
  const handle = cyl(0.09, 0.09, 0.85, mat(GRAPHITE), 8);
  handle.position.set(0.5, -0.55, 0);
  handle.rotation.z = -0.8;
  lensGroup.add(lens, glass, handle);
  group.add(block, roof, lensGroup);
  return {
    group,
    reaction: { ...emptyReaction(), tops: [roofMat], spinners: [{ mesh: lensGroup, axis: "y", speed: 0.5 }] },
  };
}

function buildGeneric(): { group: THREE.Group; reaction: Reaction } {
  const group = new THREE.Group();
  group.add(base(2.2, 2.2));
  const block = box(2.2, 1.5, 2.2, mat(WARM_WHITE));
  block.position.y = 1.05;
  const roofMat = mat(GRAPHITE);
  const roof = box(2.4, 0.25, 2.4, roofMat);
  roof.position.y = 1.92;
  const chimney = box(0.35, 0.8, 0.35, mat(GRAPHITE));
  chimney.position.set(0.7, 2.4, 0.7);
  group.add(block, roof, chimney);
  return { group, reaction: { ...emptyReaction(), tops: [roofMat] } };
}

const BUILDERS: Record<PartKind, () => { group: THREE.Group; reaction: Reaction }> = {
  entry: buildEntry,
  router: buildRouter,
  core: buildCore,
  reader: buildReader,
  sender: buildSender,
  view: buildView,
  util: buildUtil,
  data: buildData,
  cli: buildCli,
  check: buildCheck,
  search: buildSearch,
  generic: buildGeneric,
};

export function buildPartObject(icon: VideoIcon): PartObject {
  const kind = kindForIcon(icon);
  const { group, reaction } = BUILDERS[kind]();
  const accent = new THREE.Color(ACCENT);
  const baseColors: { material: THREE.MeshLambertMaterial; color: THREE.Color }[] = [];
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const material = object.material;
    if (material instanceof THREE.MeshLambertMaterial) {
      baseColors.push({ material, color: material.color.clone() });
    }
  });
  const setDim = (factor: number) => {
    for (const entry of baseColors) {
      entry.material.color.copy(entry.color).multiplyScalar(factor);
    }
  };
  const react = (value: number) => {
    const v = value < 0 ? 0 : value > 1 ? 1 : value;
    for (const material of reaction.tops) {
      material.emissive.copy(accent);
      material.emissiveIntensity = 0.85 * v;
    }
    for (const spinner of reaction.spinners) {
      spinner.mesh.rotation[spinner.axis] = spinner.speed * v * Math.PI * 2;
    }
    for (const mover of reaction.movers) {
      mover.mesh.position.y = mover.fromY + (mover.toY - mover.fromY) * v;
    }
    for (const flipper of reaction.flippers) {
      flipper.mesh.rotation.x = flipper.baseAngle - v * 1.5;
    }
    for (const riser of reaction.risers) {
      riser.mesh.position.y = riser.fromY + (riser.toY - riser.fromY) * v;
    }
    if (reaction.launch) reaction.launch.rotation.z = -v * 1.1;
  };
  react(0);
  return { kind, group, react, setDim };
}
