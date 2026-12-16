import * as THREE from "three";
import type { VideoIcon } from "@/contracts";
import { loadFonts, type LoadedFonts } from "@/features/video/fonts";
import { FRAME_HEIGHT, FRAME_WIDTH, type Scene, type Slot } from "@/features/video/layout";
import { prepareTour } from "./prepare";
import { activeStationAt, cameraAt, type CameraContext, type Vec3 } from "./camera";
import { journeyAt, storyCardAt, type JourneyContext } from "./journey";
import { buildCard, buildVisitor, placeCard, type CardProps, type VisitorProps } from "./flowProps";
import { buildPartObject, type PartObject } from "./kit";
import { layoutWorld, storySet } from "./layout3d";
import { drawLabels, drawOverlay } from "./overlay";
import { labelAlphaForRise, type LabelRequest } from "./labels";
import { showsPill, stationPillAlpha } from "./pills";
import { buildPath, buildStorySet, type PathProps, type StoryProps } from "./props";
import { makeIconTile } from "./sprites";
import { createWorld, type World } from "./world";

export type Stage = {
  frame: (tMs: number) => string;
  totalMs: number;
  scenes: Scene[];
  slots: Slot[];
  dispose: () => void;
};

export type StageData = {
  spec: Parameters<typeof prepareTour>[0];
  code: Record<string, string>;
  script: Parameters<typeof prepareTour>[2];
  depth: "beginner" | "developer" | "expert";
  durations?: Record<string, number>;
};

const OVERSHOOT = 1.12;

function easeOutBackish(t: number): number {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const s = 1.7;
  const u = x - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
}

function sceneIndexAt(scenes: Scene[], timeMs: number): number {
  for (let index = 0; index < scenes.length; index += 1) {
    const scene = scenes[index]!;
    if (timeMs < scene.startMs + scene.durationMs || index === scenes.length - 1) return index;
  }
  return Math.max(scenes.length - 1, 0);
}

function stepIndexOf(scenes: Scene[], index: number): number {
  let count = 0;
  for (let i = 0; i < index; i += 1) {
    if (scenes[i]?.kind === "steps") count += 1;
  }
  return count;
}

function projectToFrame(point: Vec3, camera: THREE.PerspectiveCamera): { x: number; y: number } {
  const projected = new THREE.Vector3(point.x, point.y, point.z).project(camera);
  return {
    x: (projected.x * 0.5 + 0.5) * FRAME_WIDTH,
    y: (-projected.y * 0.5 + 0.5) * FRAME_HEIGHT,
  };
}

export async function buildStage(glCanvas: HTMLCanvasElement, outCanvas: HTMLCanvasElement, data: StageData, fonts?: LoadedFonts): Promise<Stage> {
  const world = createWorld(glCanvas);
  const loaded = fonts ?? await loadFonts();
  const prepared = await prepareTour(data.spec, data.code, data.script, data.depth, data.durations);
  const flowStopIndexes = prepared.flow
    ? prepared.flow.stops
        .map((stop) => prepared.parts.findIndex((part) => part.moduleId === stop.moduleId))
        .filter((index) => index >= 0)
    : [];
  const layout = layoutWorld(prepared.parts.length, flowStopIndexes);
  const storyAnchors = storySet();

  const partObjects: PartObject[] = [];
  prepared.parts.forEach((part, index) => {
    const anchor = layout.positions[index]!;
    const object = buildPartObject(part.icon as VideoIcon);
    object.group.position.set(anchor.x, 0, anchor.z);
    const tile = makeIconTile(part.icon as VideoIcon, 1.7, Math.PI / 4);
    tile.position.set(0, 4.35, 0);
    object.group.add(tile);
    world.scene.add(object.group);
    partObjects.push(object);
  });

  const pathProps: PathProps = buildPath(layout.flowPath);
  world.scene.add(pathProps.strip);
  for (const dash of pathProps.dashes) world.scene.add(dash.mesh);

  const cardProps: CardProps = buildCard();
  world.scene.add(cardProps.group);

  const visitorProps: VisitorProps = buildVisitor(prepared.story.actorIcon, 2.5 / 2.75);
  visitorProps.group.position.set(layout.visitor.x, 0, layout.visitor.z);
  visitorProps.setGlow(0);
  world.scene.add(visitorProps.group);

  const storyProps: StoryProps = buildStorySet(storyAnchors.actor, storyAnchors.building, prepared.story.actorIcon);
  world.scene.add(storyProps.group);

  const cameraCtx: CameraContext = {
    scenes: prepared.timeline.scenes,
    slots: prepared.timeline.slots,
    positions: layout.positions,
    pathPoints: layout.pathPoints,
    flowPath: layout.flowPath,
    visitor: layout.visitor,
    stationFractions: layout.stationFractions,
    flowStopIndexes,
    stepPartIndexes: prepared.steps.map((step) => {
      const index = prepared.parts.findIndex((part) => part.moduleId === step.moduleId);
      return index >= 0 ? index : 0;
    }),
    story: storyAnchors,
  };
  const journeyCtx: JourneyContext = {
    scenes: prepared.timeline.scenes,
    slots: prepared.timeline.slots,
    flowPath: layout.flowPath,
    visitor: layout.visitor,
    stationFractions: layout.stationFractions,
    flowStopIndexes,
  };

  const totalMs = prepared.timeline.totalMs;
  const overlayCanvas = document.createElement("canvas");
  overlayCanvas.width = FRAME_WIDTH;
  overlayCanvas.height = FRAME_HEIGHT;
  const overlayCtx = overlayCanvas.getContext("2d");
  if (!overlayCtx) throw new Error("Canvas 2D is not available.");
  const outCtx = outCanvas.getContext("2d");
  if (!outCtx) throw new Error("Canvas 2D is not available.");

  const bigPicture = prepared.timeline.scenes.find((scene) => scene.kind === "big-picture");
  const bigPictureSlots = bigPicture
    ? prepared.timeline.slots.filter(
        (slot) =>
          slot.key.startsWith("part-") && slot.startMs >= bigPicture.startMs && slot.startMs < bigPicture.startMs + bigPicture.durationMs,
      )
    : [];
  const startHerePartIndexes = new Set<number>();
  for (const entry of prepared.startHere) {
    const moduleId = data.spec.modules.find((module) => module.files.includes(entry.file))?.id;
    const step = prepared.steps.find((candidate) => candidate.file === entry.file);
    const resolved = step?.moduleId ?? moduleId;
    const partIndex = prepared.parts.findIndex((part) => part.moduleId === resolved);
    if (partIndex >= 0) startHerePartIndexes.add(partIndex);
  }

  const frame = (tMs: number): string => {
    const time = Math.min(Math.max(tMs, 0), totalMs);
    const index = sceneIndexAt(prepared.timeline.scenes, time);
    const scene = prepared.timeline.scenes[index]!;
    const localMs = Math.min(Math.max(time - scene.startMs, 0), scene.durationMs);

    const cameraState = cameraAt(cameraCtx, time);
    world.camera.position.set(cameraState.position.x, cameraState.position.y, cameraState.position.z);
    world.camera.lookAt(cameraState.target.x, cameraState.target.y, cameraState.target.z);
    if (world.camera.fov !== cameraState.fov) {
      world.camera.fov = cameraState.fov;
      world.camera.updateProjectionMatrix();
    }

    const inScene = scene.kind === "big-picture";
    const mainFlow = scene.kind === "main-flow";
    const stepIdx = stepIndexOf(prepared.timeline.scenes, index);
    const stepPart = scene.kind === "steps" ? cameraCtx.stepPartIndexes[stepIdx] ?? -1 : -1;
    const riseByPart: number[] = [];
    partObjects.forEach((object, partIndex) => {
      let reaction = 0;
      let rise = 1;
      if (inScene) {
        const slot = bigPictureSlots[partIndex];
        const startLocal = slot ? slot.startMs - (bigPicture?.startMs ?? 0) : partIndex * 1200;
        const raw = Math.min(Math.max((localMs - startLocal) / 1100, 0), 1);
        rise = raw;
        const t = easeOutBackish(raw);
        object.group.scale.setScalar(Math.max(t * OVERSHOOT * (1 - (Math.max(t, 1) - 1) * 0.55), 0.0001));
        object.group.position.y = (1 - t) * -2.2;
        reaction = Math.max(0, t - 0.9) * 4;
      } else {
        object.group.scale.setScalar(1);
        object.group.position.y = 0;
      }
      riseByPart[partIndex] = rise;
      if (mainFlow) {
        const active = activeStationAt(cameraCtx, time);
        const reached = cameraCtx.flowStopIndexes.indexOf(partIndex);
        if (reached >= 0 && active === partIndex) reaction = 1;
      }
      if (partIndex === stepPart) {
        reaction = Math.min(Math.max(localMs / 700, 0), 1);
      }
      if (scene.kind === "summary" && startHerePartIndexes.has(partIndex)) {
        reaction = 0.6 + 0.4 * Math.sin(Math.min(localMs / 800, 1) * Math.PI);
      }
      object.react(Math.min(Math.max(reaction, 0), 1));
      object.setDim(scene.kind === "title" ? 0.55 : 1);
    });

    const journey = journeyAt(journeyCtx, time);
    const storyCard = storyCardAt(journeyCtx, time, prepared.timeline.scenes.find((entry) => entry.kind === "story"), storyProps.from, storyProps.to);
    let cardLabel: { text: string; visible: boolean } | null = null;
    if (scene.kind === "story") {
      cardProps.group.visible = storyCard.visible;
      if (storyCard.visible) {
        placeCard(cardProps, storyCard.position, storyCard.heading);
        cardProps.setKind(storyCard.kind);
        cardLabel = {
          text: storyCard.kind === "page" ? prepared.story.output : prepared.story.input,
          visible: true,
        };
      }
    } else if (mainFlow) {
      cardProps.group.visible = journey.visible;
      if (journey.visible) {
        placeCard(cardProps, journey.position, journey.heading);
        cardProps.setKind(journey.kind);
        cardLabel = { text: prepared.flow?.subject ?? "", visible: true };
      }
    } else {
      cardProps.group.visible = false;
    }
    visitorProps.group.visible = mainFlow;
    visitorProps.setGlow(mainFlow ? journey.visitorGlow : 0);

    if (mainFlow) {
      pathProps.setLit(journey.kind === "page" ? 0 : 1);
      pathProps.setDraw(null);
    } else if (inScene) {
      const drawT = easeOutMix(localMs / Math.max((bigPicture?.durationMs ?? 8000) * 0.75, 1));
      pathProps.setDraw(drawT);
      pathProps.setLit(null);
    } else {
      pathProps.setDraw(null);
      pathProps.setLit(null);
    }

    world.renderer.render(world.scene, world.camera);

    const labels: LabelRequest[] = [];
    const addLabel = (text: string, point: THREE.Vector3, key: string, size = 44, alpha = 1): void => {
      if (alpha <= 0.01) return;
      const projected = projectToFrame(point, world.camera);
      if (projected.x < -80 || projected.x > FRAME_WIDTH + 80 || projected.y < -60 || projected.y > FRAME_HEIGHT + 60) return;
      labels.push({ key, text, x: projected.x, y: projected.y, width: 200, size, height: size + 24, alpha });
    };
    const activeStation = mainFlow ? activeStationAt(cameraCtx, time) : -1;
    prepared.parts.forEach((part, partIndex) => {
      const alpha = stationPillAlpha(scene.kind, partIndex, {
        rise: riseByPart[partIndex] ?? 0,
        activeStation,
        stepPart,
      });
      const anchorPos = layout.positions[partIndex] ?? { x: 0, y: 0, z: 0 };
      addLabel(part.label, new THREE.Vector3(anchorPos.x, 5.2, anchorPos.z), `part-${partIndex}`, 48, alpha);
    });
    if (showsPill(scene.kind, "actor")) {
      addLabel(prepared.story.actor, new THREE.Vector3(storyAnchors.actor.x, 3.3, storyAnchors.actor.z), "actor");
    }
    if (showsPill(scene.kind, "project")) {
      addLabel(prepared.repo, new THREE.Vector3(storyAnchors.building.x, 3.4, storyAnchors.building.z), "project");
    }
    if (showsPill(scene.kind, "story") && storyCard.visible) {
      const anchor = cardProps.group.position;
      addLabel(storyCard.kind === "page" ? prepared.story.output : prepared.story.input, new THREE.Vector3(anchor.x, 2.7, anchor.z), "story-card", 48);
    }
    if (showsPill(scene.kind, "card") && journey.visible) {
      const anchor = cardProps.group.position;
      addLabel(prepared.flow?.subject ?? "", new THREE.Vector3(anchor.x, 2.7, anchor.z), "card");
    }

    const anchor = cameraCtx.stepPartIndexes[stepIdx] ?? 0;
    const objectPos = layout.positions[anchor] ?? { x: 0, y: 0, z: 0 };
    const objectPoint = projectToFrame(new THREE.Vector3(objectPos.x, 1.6, objectPos.z), world.camera);
    const masks = drawOverlay(overlayCtx, prepared, loaded, time, scene, localMs, stepIdx, objectPoint, totalMs > 0 ? time / totalMs : 1);
    if (scene.kind !== "title") drawLabels(overlayCtx, labels, loaded, masks);

    outCtx.setTransform(1, 0, 0, 1, 0, 0);
    outCtx.drawImage(glCanvas, 0, 0, FRAME_WIDTH, FRAME_HEIGHT);
    outCtx.drawImage(overlayCanvas, 0, 0);
    return outCanvas.toDataURL("image/jpeg", 0.92);
  };

  frame(0);

  return {
    frame,
    totalMs,
    scenes: prepared.timeline.scenes,
    slots: prepared.timeline.slots,
    dispose: () => {
      world.dispose();
      overlayCanvas.width = 0;
    },
  };
}

function flowSlotIndexes(slots: Slot[], scene: Scene): Slot[] {
  const end = scene.startMs + scene.durationMs;
  return slots.filter(
    (slot) => slot.startMs >= scene.startMs && slot.startMs < end && slot.key.startsWith("flow-") && slot.key !== "flow-tail",
  );
}

function easeOutMix(t: number): number {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  return 1 - Math.pow(1 - x, 3);
}
