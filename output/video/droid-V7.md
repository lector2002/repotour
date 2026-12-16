# V7: Simple 3D explainer, part 1: the 3D stage

Repo: RepoTour (Next.js 16, TypeScript, vitest). Read `AI-CONTEXT.md` and `AGENTS.md` first, and the Next docs in `node_modules/next/dist/docs/` before you add a route. Do not run `npm run build`, do not start or stop servers, do not read `.env.local`, do not change Nexus routing (open models only). No comments that describe what code does.

## Why

The owner saw the current 86 s explainer (flat 2D cards on a dark page, `src/features/video/`) and said: "i want videos to be more visual, simple 3D explaination videos".

Keep: the video script from Nexus (`src/server/video/script.ts`, `src/contracts/videoScript.ts`), the Kokoro voice (`src/server/video/voice.ts`, `/api/video-voice`), the scene order and timing with voice slots (`buildTimeline` in `src/features/video/layout.ts`: title, story, big picture, main flow, steps, summary), Beginner captions, 1920x1080, 60 to 90 s.
Change: the pictures, from flat boxes to a simple 3D world drawn with Three.js.

This run builds the 3D stage page and its per-frame hook. A second run will add the server render job (headless browser + ffmpeg); do not build that now.

## What to build

### 1. A stage page: `/video-stage/[owner]/[repo]?depth=beginner`

- A client page that loads the latest tour (as the player page does), the cached video script (`POST /api/video-script`), and the voice line durations (`POST /api/video-voice`, read only `key` and `durationMs`; if `?voice=0`, no voice), builds the timeline with `buildTimeline`, builds the 3D scene, and renders into one 1920x1080 canvas fixed at the top-left (no other UI, no scrollbars, body margin 0, background the scene colour).
- `window.__stage = { ready: true, totalMs, scenes: [{kind,startMs,durationMs}], slots, frame(tMs): string }`. `frame(tMs)` sets the whole world to time `tMs` (a pure function of time: no `Math.random`, no `Date.now`, no `performance.now`, no state carried between calls, so frames can be drawn in any order), renders, composites the 2D overlay, and returns `toDataURL("image/jpeg", 0.92)` of the final 1920x1080 frame. Set `ready` only after fonts (`document.fonts.load` for the sizes used, as `src/features/video/fonts.ts` does), textures and the first render are done.
- `npm i three` (and `@types/three` as a dev dependency). Plain Three.js, no react-three-fiber. `WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })`, `setPixelRatio(1)`, shadows on (`PCFSoftShadowMap`, one directional light with a 2048 shadow map, plus a hemisphere light).

### 2. The world (`src/features/video3d/`, one file per concern, files under 400 lines)

- Look: clean low-poly / isometric toy world. One ground plane (colour #161d27) on a background #0b1016 with light fog so the ground fades at the horizon. Objects in warm white #e8ecf1 and graphite #2a3442 with flat shading, the RepoTour accent #5eead4 for the active thing only, soft shadows. Few colours, no textures except the icon and label sprites, no clutter.
- A kit of reusable 3D parts built from Three.js primitives (boxes, cylinders, cones, tori; no model files), chosen by kind. Map the script part icon to a kind: `door` -> entry (a gate: two pillars and a lintel on a plinth), `route` -> router (a round tower with a signpost of three arms), `gear` -> core (a building block with a gear on its roof), `inbox` -> reader (a low building with a conveyor slot and a scanner ring), `outbox` -> sender (a building with a raised launch arm), `eye` -> view (an easel/billboard with stacked page sheets), `wrench` -> util (a workshop block with a wrench), `database` -> data (a stack of three cylinders), `terminal` -> cli (a monitor block), `shield` -> check (a tower with a check-mark sign), `search` -> search (a block with a lens ring), anything else -> generic (a rounded block). Each object is about 2.4 units wide; it gets its existing 2D icon (draw it with the code in `src/features/video/icons.ts` into a 256 px canvas -> `CanvasTexture`) on a small floating tile above it, and its label as a camera-facing sprite (Instrument Sans 600, rendered so it reads at about 48 px on the frame) in front of it.
- Every object has a reaction driven by a 0..1 value: it lights up (accent emissive on its top surfaces), the gear turns, the gate opens, the launch arm lifts, the pages flip, the scanner ring rises; all as pure functions of time.
- Layout: the parts in flow order (use `orderParts`) along a gentle S-curve path on the ground (spacing about 5 units), joined by a flat path strip (#222c39) with small accent dashes that light up as the packet passes. Write the layout as a pure function (`layoutWorld(count)` -> positions, path points) and test that objects never overlap and the whole layout fits a 16:9 camera frame from the overview camera.
- The packet: a small glowing sphere (accent, emissive, with a small point light so it lights the ground under it) that moves along the path, with a short fading trail of 6 small spheres. Its label (`flow.subject`) floats above it as a sprite.

### 3. Scenes and camera (all pure functions of time, eased with cubic-bezier(0.22,1,0.36,1))

- Title: the camera flies in from high and far to a three-quarter view of the whole world; the objects are already there, dim. 2D overlay: repo name 112 px, tagline 56 px, the files chip, centred in the upper half on a soft dark gradient so they read over the 3D.
- Story: a separate small set on the same ground, left of the world: a low-poly person (capsule body, sphere head) or a phone (by `story.actorIcon`) on the left, the project as one big building with its name on the right; the packet travels from the person to the building with the `input` label, then back with the `output` label. Camera framed so the person and the building fill the frame width.
- Big picture: the camera orbits slowly (about 40 degrees) around the whole world; the objects rise out of the ground one by one (scale and y, with a small overshoot) in flow order as each part's voice slot starts; the path strip draws itself between them.
- Main flow: the camera follows the packet at a three-quarter angle from behind and above; when the packet reaches each stop's object, that object reacts and the caption is that stop's caption.
- Steps: for each step, the camera moves close to the step's part object (the object sits in the left third of the frame), and a code panel appears on the right 56 % of the frame as a 2D overlay (reuse the code drawing and focus-line logic of the current 2D renderer: up to 5 lines, 56 px down to 40 px mono, the focus line lit with the sweep, the callout pill), with a thin accent line from the panel to the object; then the camera pulls back at the end of the step.
- Summary: the camera rises to a high overview; the objects of the "Start here" files light up; a 2D overlay panel lists the files as now ("Want to read the code? Start here", 52 px paths, 44 px why), and the footer "Made with RepoTour, routed by Fireworks Nexus" at 40 px.
- Every scene: the caption band at the bottom, 56 px Instrument Sans 600, on a dark band (#0b1016 at 80 % opacity) so it reads over the 3D; a 6 px progress bar; the "RepoTour" wordmark top-left at 32 px. Crossfade 400 ms between scenes is optional; a camera cut with a fade through dark is fine.
- Fill the frame: the 3D world or the overlays must cover the frame; no large empty dark areas. Frame the cameras from the layout bounds.

### 4. Code organisation

- `src/features/video3d/`: `world.ts` (renderer, scene, lights, ground), `kit.ts` (the parts by kind and their reactions), `layout3d.ts` (pure layout + tests), `camera.ts` (pure camera keyframes per scene + tests), `overlay.ts` (2D overlay: captions, title, code panel, summary; reuse code and colours from `src/features/video/` where you can), `stage.ts` (wires everything, `frame(t)`), `kind.ts` (icon -> kind, tested).
- Leave the current 2D renderer and the dialog as they are in this run.

## Tests (all must pass)

- `npm run typecheck`, `npm test`.
- New unit tests: icon -> kind mapping covers every icon; `layoutWorld(1..5)` has no overlaps and fits the overview frame; camera keyframes are deterministic (same t, same camera) and continuous at scene borders (no jump bigger than a small epsilon except at a declared cut); the packet position along the path is monotonic within the flow scene.
