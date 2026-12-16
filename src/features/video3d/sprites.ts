import * as THREE from "three";
import { drawIcon } from "@/features/video/icons";
import type { VideoIcon } from "@/contracts";

const TILE = 256;

export function iconTexture(icon: VideoIcon): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = TILE;
  canvas.height = TILE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(canvas);
  ctx.fillStyle = "rgba(23, 28, 36, 0.92)";
  ctx.beginPath();
  ctx.roundRect(0, 0, TILE, TILE, 44);
  ctx.fill();
  ctx.strokeStyle = "rgba(232, 236, 241, 0.16)";
  ctx.lineWidth = 4;
  ctx.stroke();
  drawIcon(ctx, icon, TILE / 2, TILE / 2, 1, "#5eead4", 150, 7);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function makeIconTile(icon: VideoIcon, sizeUnits: number, yaw: number): THREE.Mesh {
  const texture = iconTexture(icon);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(sizeUnits, sizeUnits),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide }),
  );
  mesh.rotation.y = yaw;
  return mesh;
}
