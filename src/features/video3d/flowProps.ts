import * as THREE from "three";
import type { ActorIcon } from "@/contracts";
import { ACCENT, GRAPHITE, WARM_WHITE } from "./world";
import { drawIcon } from "@/features/video/icons";
import type { Vec3 } from "./layout3d";

const CARD_W = 1.2;
const CARD_H = 0.8;
const PAGE_W = 1.6;
const PAGE_H = 1.1;

export type CardProps = {
  group: THREE.Group;
  setKind: (kind: "request" | "page") => void;
};

function roundedTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function requestCardTexture(): THREE.CanvasTexture {
  return roundedTexture(256, 176, (ctx) => {
    ctx.fillStyle = "#eef1f4";
    ctx.beginPath();
    ctx.roundRect(6, 6, 244, 164, 24);
    ctx.fill();
    ctx.strokeStyle = "#5eead4";
    ctx.lineWidth = 8;
    ctx.stroke();
    drawIcon(ctx, "inbox", 128, 88, 1, "#3a4656", 76, 6);
  });
}

function pageCardTexture(): THREE.CanvasTexture {
  return roundedTexture(256, 176, (ctx) => {
    ctx.fillStyle = "#5eead4";
    ctx.beginPath();
    ctx.roundRect(6, 6, 244, 164, 24);
    ctx.fill();
    ctx.strokeStyle = "#eef1f4";
    ctx.lineWidth = 8;
    ctx.stroke();
    drawIcon(ctx, "doc", 128, 88, 1, "#0b1016", 76, 6);
  });
}

export function buildCard(): CardProps {
  const group = new THREE.Group();
  const request = requestCardTexture();
  const page = pageCardTexture();
  const material = new THREE.MeshBasicMaterial({ map: request, transparent: true, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W, CARD_H), material);
  mesh.position.y = 1.4;
  const glow = new THREE.PointLight(ACCENT, 14, 8, 1.7);
  glow.position.y = 1.4;
  group.add(mesh, glow);
  const setKind = (kind: "request" | "page"): void => {
    material.map = kind === "page" ? page : request;
    material.needsUpdate = true;
    const w = kind === "page" ? PAGE_W : CARD_W;
    const h = kind === "page" ? PAGE_H : CARD_H;
    mesh.geometry.dispose();
    mesh.geometry = new THREE.PlaneGeometry(w, h);
  };
  return { group, setKind };
}

export function placeCard(props: CardProps, position: Vec3, heading: number): void {
  props.group.position.set(position.x, 0, position.z);
  props.group.rotation.y = heading;
}

export type VisitorProps = {
  group: THREE.Group;
  setGlow: (value: number) => void;
};

function visitorBody(): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: WARM_WHITE, flatShading: true });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 1.15, 4, 14), bodyMat);
  body.position.y = 1.2;
  body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.45, 18, 14), bodyMat);
  head.position.y = 2.3;
  head.castShadow = true;
  group.add(body, head);
  return group;
}

export function buildVisitor(icon: ActorIcon, scale = 1): VisitorProps {
  const group = new THREE.Group();
  let body: THREE.Group;
  if (icon === "person") {
    body = visitorBody();
  } else {
    body = new THREE.Group();
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 0.85, 0.4, 16),
      new THREE.MeshLambertMaterial({ color: GRAPHITE, flatShading: true }),
    );
    plinth.position.y = 0.2;
    plinth.castShadow = true;
    const device = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 2.3, 0.2),
      new THREE.MeshLambertMaterial({ color: WARM_WHITE, flatShading: true }),
    );
    device.position.y = 1.6;
    device.rotation.x = -0.12;
    device.castShadow = true;
    body.add(plinth, device);
  }
  body.scale.setScalar(scale);
  const materials: THREE.MeshLambertMaterial[] = [];
  body.traverse((object) => {
    if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshLambertMaterial) {
      materials.push(object.material);
    }
  });
  const baseColors = materials.map((material) => material.color.clone());
  const ring = new THREE.PointLight(ACCENT, 0, 9, 1.6);
  ring.position.y = 1.6;
  group.add(body, ring);
  const setGlow = (value: number): void => {
    const v = value < 0 ? 0 : value > 1 ? 1 : value;
    ring.intensity = 26 * v;
    materials.forEach((material, index) => {
      material.emissive.setHex(ACCENT);
      material.emissiveIntensity = 0.55 * v;
      material.color.copy(baseColors[index] ?? material.color);
    });
  };
  return { group, setGlow };
}



