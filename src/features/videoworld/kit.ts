import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export const COLORS = {
  bg: 0xe9edf1,
  ground: 0xdde3e9,
  cream: 0xf7f3ec,
  slate: 0x46546a,
  coral: 0xf08a6c,
  accent: 0x2fc9b0,
  accentLight: 0x5eead4,
  dark: 0x2a3340,
  off: 0xb9c2cc,
  road: 0xb3bdc9,
  glass: 0xbfe9f5,
  bulbOn: 0xffd66b,
  cardboard: 0xd9a066,
  check: 0x22b573,
} as const;

export const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
export const ramp = (t: number, from: number, len: number) => clamp01((t - from) / len);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function ease(x: number): number {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeOutBack(x: number): number {
  const t = clamp01(x);
  const c = 1.7;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
}

export function mat(color: number, opts: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...opts });
}

export function glowMat(color: number): THREE.MeshStandardMaterial {
  return mat(color, { emissive: new THREE.Color(COLORS.accentLight), emissiveIntensity: 0 });
}

export function shadowed<T extends THREE.Mesh>(mesh: T): T {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function rbox(w: number, h: number, d: number, color: number | THREE.Material, radius = 0.12): THREE.Mesh {
  const geometry = new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, w / 2, h / 2, d / 2));
  const material = typeof color === "number" ? mat(color) : color;
  return shadowed(new THREE.Mesh(geometry, material));
}

export function at<T extends THREE.Object3D>(object: T, x: number, y: number, z: number): T {
  object.position.set(x, y, z);
  return object;
}

export function setGlow(material: THREE.MeshStandardMaterial, base: number, lit: number, k: number, strength = 0.5): void {
  material.color.set(base).lerp(new THREE.Color(lit), k);
  material.emissive.set(lit);
  material.emissiveIntensity = k * strength;
}
