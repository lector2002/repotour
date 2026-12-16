import * as THREE from "three";

export const SKY_TOP = 0x1d2733;
export const SKY_HORIZON = 0x121922;
export const GROUND_COLOR = 0x2b3644;
export const GRID_COLOR = 0x334050;
export const PATH_COLOR = 0x222c39;
export const WARM_WHITE = 0xeef1f4;
export const GRAPHITE = 0x3a4656;
export const ACCENT = 0x5eead4;

export type World = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sun: THREE.DirectionalLight;
  dispose: () => void;
};

const SKY_VERTEX = `
varying vec3 vPosition;
void main() {
  vPosition = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FRAGMENT = `
uniform vec3 topColor;
uniform vec3 horizonColor;
varying vec3 vPosition;
void main() {
  float h = clamp(vPosition.y / 90.0, 0.0, 1.0);
  gl_FragColor = vec4(mix(horizonColor, topColor, pow(h, 0.75)), 1.0);
}`;

function gridTexture(): THREE.CanvasTexture {
  const tile = 64;
  const canvas = document.createElement("canvas");
  canvas.width = tile;
  canvas.height = tile;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#2b3644";
    ctx.fillRect(0, 0, tile, tile);
    ctx.strokeStyle = "rgba(51, 64, 80, 0.85)";
    ctx.lineWidth = 1.3;
    ctx.strokeRect(0.65, 0.65, tile - 1.3, tile - 1.3);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(320, 320);
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createWorld(canvas: HTMLCanvasElement): World {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(1920, 1080, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(SKY_HORIZON, 55, 170);

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(200, 24, 16),
    new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      uniforms: {
        topColor: { value: new THREE.Color(SKY_TOP) },
        horizonColor: { value: new THREE.Color(SKY_HORIZON) },
      },
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    }),
  );
  scene.add(sky);

  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 400);

  const hemi = new THREE.HemisphereLight(0xf2f6fb, 0x1c2530, 1.6);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff4e6, 2.6);
  sun.position.set(14, 26, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -42;
  sun.shadow.camera.right = 42;
  sun.shadow.camera.top = 42;
  sun.shadow.camera.bottom = -42;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 120;
  sun.shadow.bias = -0.0004;
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(640, 640),
    new THREE.MeshLambertMaterial({ map: gridTexture() }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  scene.add(ground);

  return {
    renderer,
    scene,
    camera,
    sun,
    dispose: () => {
      renderer.dispose();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Sprite) {
          object.geometry?.dispose();
          const material = object.material;
          if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
          else material?.dispose();
        }
      });
    },
  };
}
