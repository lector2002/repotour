import * as THREE from "three";
import type { Role } from "./roles";
import { at, COLORS, ease, easeOutBack, glowMat, lerp, mat, ramp, rbox, setGlow, shadowed } from "./kit";

export type Prop = {
  group: THREE.Group;
  // Where the letter lies while this step works on it, in the prop's own space.
  dock: THREE.Vector3;
  anchor: THREE.Object3D;
  // k runs 0 to 1 through the step's one action and stays at 1 afterwards.
  act: (k: number) => void;
  // How far through the action the letter changes (tint, check, parcel), or null.
  changeAt: number | null;
};

const PLATE = 0xcfd6de;
export const DESK_TOP = 1.0;

function desk(group: THREE.Group, w = 1.6, d = 1.5, top = DESK_TOP): void {
  group.add(at(rbox(w, 0.2, d, COLORS.slate, 0.07), 0, top - 0.1, 0));
  for (const [x, z] of [[-w / 2 + 0.15, -d / 2 + 0.15], [w / 2 - 0.15, -d / 2 + 0.15], [-w / 2 + 0.15, d / 2 - 0.15], [w / 2 - 0.15, d / 2 - 0.15]] as const) {
    group.add(at(rbox(0.14, top - 0.2, 0.14, COLORS.slate, 0.04), x, (top - 0.2) / 2 + 0.06, z));
  }
}

function frontDock(): THREE.Vector3 {
  return new THREE.Vector3(0, DESK_TOP + 0.12, 0.3);
}

function startProp(group: THREE.Group): Prop {
  group.add(at(rbox(1.2, 1.3, 0.9, COLORS.slate, 0.1), 0, 0.75, -0.1));
  const leverPivot = at(new THREE.Group(), 0, 0.85, 0.38);
  const handle = at(rbox(0.16, 0.7, 0.16, COLORS.coral, 0.06), 0, 0.35, 0);
  const knob = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), mat(COLORS.coral)));
  knob.position.y = 0.72;
  leverPivot.add(handle, knob);
  group.add(leverPivot);
  group.add(at(shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.3, 20), mat(COLORS.dark))), 0, 1.55, -0.1));
  const bulbMat = mat(0x9aa6b4, { emissive: new THREE.Color(COLORS.bulbOn), emissiveIntensity: 0 });
  const bulb = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.5, 28, 20), bulbMat));
  bulb.position.set(0, 2.1, -0.1);
  group.add(bulb);
  const haloMat = new THREE.MeshBasicMaterial({ color: COLORS.bulbOn, transparent: true, opacity: 0, depthWrite: false });
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.8, 28, 20), haloMat);
  halo.position.copy(bulb.position);
  group.add(halo);
  const rays: THREE.Mesh[] = [];
  const rayMat = new THREE.MeshBasicMaterial({ color: 0xf5b82e });
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    const ray = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 0.1), rayMat);
    ray.position.set(Math.sin(angle) * 0.95, 2.1 + Math.cos(angle) * 0.95, -0.1);
    ray.rotation.z = -angle;
    group.add(ray);
    rays.push(ray);
  }
  const act = (k: number) => {
    leverPivot.rotation.x = lerp(2.5, 0.35, ease(ramp(k, 0, 0.3)));
    const on = ease(ramp(k, 0.3, 0.2));
    bulbMat.color.set(0x9aa6b4).lerp(new THREE.Color(COLORS.bulbOn), on);
    bulbMat.emissiveIntensity = on * 1.1;
    const flash = ramp(k, 0.3, 0.25);
    haloMat.opacity = on * 0.32;
    halo.scale.setScalar(Math.max(0.6 + 0.4 * easeOutBack(flash), 0.001));
    halo.visible = on > 0.01;
    rays.forEach((ray) => {
      ray.visible = on > 0.01;
      ray.scale.setScalar(Math.max(easeOutBack(ramp(k, 0.35, 0.25)), 0.001));
    });
  };
  return { group, dock: new THREE.Vector3(0, 1.6, 0.7), anchor: bulb, act, changeAt: null };
}

function routeProp(group: THREE.Group): Prop {
  desk(group);
  const slotColors = [COLORS.coral, COLORS.slate, COLORS.accent];
  const slots = slotColors.map((color, i) => {
    const slotMat = mat(color, { emissive: new THREE.Color(COLORS.accentLight), emissiveIntensity: 0 });
    const slot = at(rbox(0.38, 0.55, 0.32, slotMat, 0.08), (i - 1) * 0.5, DESK_TOP + 0.28, -0.52);
    group.add(slot);
    return { slot, slotMat };
  });
  group.add(at(rbox(0.14, 0.9, 0.14, COLORS.dark, 0.05), 0, DESK_TOP + 0.45, -0.05));
  const armPivot = at(new THREE.Group(), 0, DESK_TOP + 0.95, -0.05);
  armPivot.add(at(rbox(0.75, 0.14, 0.18, COLORS.coral, 0.06), 0.35, 0, 0));
  group.add(armPivot);
  const aim = (x: number) => Math.atan2(0.47, x);
  const from = aim(-0.5);
  const to = aim(0.5);
  const act = (k: number) => {
    armPivot.rotation.y = lerp(from, to, ease(ramp(k, 0, 0.45)));
    const picked = ease(ramp(k, 0.45, 0.25));
    const chosen = slots[2]!;
    chosen.slotMat.emissiveIntensity = picked * 0.55;
    chosen.slot.scale.set(1, 1 + picked * 0.35, 1);
    chosen.slot.position.y = DESK_TOP + 0.28 + picked * 0.1;
  };
  return { group, dock: frontDock(), anchor: armPivot, act, changeAt: null };
}

function readProp(group: THREE.Group): Prop {
  desk(group);
  const body = at(shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.9, 20), mat(COLORS.coral))), 0.55, DESK_TOP + 0.35, -0.6);
  const head = at(shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 14), mat(COLORS.cream))), 0.55, DESK_TOP + 1.05, -0.6);
  group.add(body, head);
  const glass = new THREE.Group();
  const ring = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.05, 12, 32), mat(COLORS.dark)));
  const lensMat = new THREE.MeshStandardMaterial({ color: COLORS.glass, transparent: true, opacity: 0.3, roughness: 0.2, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0 });
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.4, 28), lensMat);
  const grip = at(rbox(0.12, 0.55, 0.12, COLORS.dark, 0.05), 0.42, -0.42, 0);
  grip.rotation.z = 0.8;
  glass.add(ring, lens, grip);
  group.add(glass);
  const act = (k: number) => {
    const sweep = ease(ramp(k, 0, 0.55));
    const lift = Math.sin(clampedPi(ramp(k, 0, 0.55))) * 0.15;
    glass.position.set(lerp(-0.55, -0.05, sweep), DESK_TOP + 0.75 + lift, 0.55);
    glass.rotation.x = -0.5;
    glass.scale.setScalar(1 + ease(ramp(k, 0.55, 0.2)) * 0.25);
    lensMat.emissiveIntensity = Math.sin(clampedPi(ramp(k, 0.55, 0.3))) * 0.6;
    head.position.y = DESK_TOP + 1.05 - Math.sin(clampedPi(ramp(k, 0.6, 0.25))) * 0.12;
  };
  return { group, dock: frontDock(), anchor: glass, act, changeAt: null };
}

function clampedPi(x: number): number {
  return Math.min(Math.max(x, 0), 1) * Math.PI;
}

function transformProp(group: THREE.Group): Prop {
  desk(group);
  for (const x of [-0.7, 0.7]) group.add(at(rbox(0.16, 1.5, 0.16, COLORS.dark, 0.05), x, DESK_TOP + 0.75, 0.3));
  group.add(at(rbox(1.56, 0.18, 0.3, COLORS.dark, 0.06), 0, DESK_TOP + 1.55, 0.3));
  const press = at(rbox(1.0, 0.32, 0.8, COLORS.coral, 0.08), 0, DESK_TOP + 1.25, 0.3);
  group.add(press);
  const act = (k: number) => {
    const down = ease(ramp(k, 0, 0.3)) - ease(ramp(k, 0.55, 0.3));
    press.position.y = DESK_TOP + 1.25 - down * 0.85;
  };
  return { group, dock: frontDock(), anchor: press, act, changeAt: 0.42 };
}

function storeProp(group: THREE.Group): Prop {
  group.add(at(rbox(1.3, 1.6, 1.0, COLORS.slate, 0.1), 0, 0.82, -0.25));
  const drawers = [0.35, 0.85, 1.35].map((y) => {
    const drawer = at(rbox(1.1, 0.38, 0.9, COLORS.cream, 0.06), 0, y, -0.2);
    drawer.add(at(rbox(0.36, 0.08, 0.08, COLORS.dark, 0.03), 0, 0, 0.47));
    group.add(drawer);
    return drawer;
  });
  const copy = at(rbox(0.62, 0.05, 0.44, 0xffffff, 0.02), 0, 1.75, -0.2);
  copy.visible = false;
  group.add(copy);
  const middle = drawers[1]!;
  const act = (k: number) => {
    const open = ease(ramp(k, 0, 0.2)) - ease(ramp(k, 0.7, 0.2));
    middle.position.z = -0.2 + open * 0.75;
    const drop = ease(ramp(k, 0.25, 0.35));
    copy.visible = k > 0.22 && k < 0.9;
    copy.position.set(0, lerp(1.9, 1.0, drop), k < 0.6 ? lerp(-0.2, 0.55, drop) : middle.position.z);
  };
  return { group, dock: new THREE.Vector3(0, 1.75, -0.2), anchor: middle, act, changeAt: null };
}

function sendProp(group: THREE.Group): Prop {
  const body = at(rbox(1.3, 1.0, 1.1, COLORS.accent, 0.16), 0, 0.6, -0.1);
  group.add(body);
  group.add(at(rbox(0.8, 0.08, 0.16, COLORS.dark, 0.03), 0, 1.11, 0.05));
  group.add(at(rbox(0.1, 1.2, 0.1, COLORS.dark, 0.04), 0.72, 0.6, 0.2));
  const flagPivot = at(new THREE.Group(), 0.72, 1.15, 0.2);
  flagPivot.add(at(rbox(0.08, 0.5, 0.42, COLORS.coral, 0.04), 0, 0.25, 0.18));
  group.add(flagPivot);
  const act = (k: number) => {
    flagPivot.rotation.x = lerp(Math.PI / 2, 0, easeOutBack(ramp(k, 0.55, 0.3)));
  };
  return { group, dock: new THREE.Vector3(0, 1.45, 0.05), anchor: flagPivot, act, changeAt: 0.45 };
}

function configProp(group: THREE.Group): Prop {
  desk(group, 1.6, 1.5, 0.75);
  group.add(at(rbox(0.16, 0.9, 0.16, COLORS.dark, 0.05), 0, 1.15, -0.5));
  const panel = at(new THREE.Group(), 0, 1.75, -0.5);
  panel.rotation.x = -0.35;
  group.add(panel);
  panel.add(rbox(1.5, 1.0, 0.2, COLORS.slate, 0.08));
  const knob = at(new THREE.Group(), -0.4, 0, 0.12);
  knob.add(shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.18, 28), mat(COLORS.coral))).rotateX(Math.PI / 2));
  knob.add(at(rbox(0.08, 0.26, 0.06, COLORS.cream, 0.02), 0, 0.14, 0.1));
  panel.add(knob);
  const nubs = [0.15, 0.4, 0.65].map((x) => {
    panel.add(at(rbox(0.06, 0.7, 0.04, COLORS.dark, 0.02), x, 0, 0.11));
    const nub = at(rbox(0.18, 0.14, 0.1, COLORS.accentLight, 0.03), x, -0.2, 0.15);
    panel.add(nub);
    return nub;
  });
  const act = (k: number) => {
    knob.rotation.z = -ease(ramp(k, 0, 0.45)) * 2.2;
    nubs.forEach((nub, i) => {
      nub.position.y = lerp(-0.2, [0.22, -0.05, 0.12][i]!, ease(ramp(k, 0.15 + i * 0.1, 0.3)));
    });
  };
  return { group, dock: new THREE.Vector3(0, 0.87, 0.35), anchor: panel, act, changeAt: null };
}

function testProp(group: THREE.Group): Prop {
  desk(group);
  group.add(at(rbox(0.16, 1.7, 0.16, COLORS.dark, 0.05), -0.62, DESK_TOP + 0.85, -0.45));
  const lightMat = glowMat(COLORS.off);
  const light = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14), lightMat));
  light.position.set(-0.62, DESK_TOP + 1.85, -0.45);
  group.add(light);
  const stamp = new THREE.Group();
  stamp.add(at(rbox(0.12, 0.55, 0.12, COLORS.dark, 0.04), 0, 0.4, 0));
  stamp.add(rbox(0.6, 0.28, 0.5, COLORS.check, 0.08));
  group.add(stamp);
  const act = (k: number) => {
    const down = ease(ramp(k, 0, 0.3)) - ease(ramp(k, 0.5, 0.3));
    stamp.position.set(0, DESK_TOP + 1.35 - down * 0.95, 0.3);
    setGlow(lightMat, COLORS.off, COLORS.check, ease(ramp(k, 0.45, 0.2)), 0.6);
  };
  return { group, dock: frontDock(), anchor: stamp, act, changeAt: 0.4 };
}

const BUILDERS: Record<Role, (group: THREE.Group) => Prop> = {
  start: startProp,
  route: routeProp,
  read: readProp,
  transform: transformProp,
  store: storeProp,
  send: sendProp,
  config: configProp,
  test: testProp,
};

export function buildProp(role: Role): Prop & { plateMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const plateMat = glowMat(PLATE);
  group.add(at(rbox(1.7, 0.1, 1.7, plateMat, 0.08), 0, 0.05, 0));
  const prop = BUILDERS[role](group);
  prop.act(0);
  return { ...prop, plateMat };
}
