# V1: Explainer video, scene by scene

Repo: RepoTour (Next.js 16, TypeScript, vitest). Read `AI-CONTEXT.md` and `AGENTS.md` first. Read the Next docs in `node_modules/next/dist/docs/` before you touch a route.

## Why

The owner said: "i want the video to be more visual, easy to understand, user-friendly".
The "Make video" export (`src/features/video/`) now draws the player screenshot for every frame: a cropped map, a wall of 11 px code and a paragraph of 14 px grey text, at 1280x720. At phone size nothing is readable, and the text is the Expert jargon.

Goal: a 60 to 90 s (aim about 70 s) 1920x1080 explainer that a non-developer understands with the sound off, on a phone. One idea per scene. Captions only (no audio).

## What to build

### 1. Video script from Nexus (server)

- `src/contracts/videoScript.ts` (export from `src/contracts/index.ts`): zod schema `videoScriptSchema`:
  - `version: 1`, `source: "nexus" | "fallback"`, `model?: string`
  - `tagline: Captions` (one plain sentence on what the project is)
  - `parts`: 1 to 7 items `{ moduleId, label, icon, caption: Captions }`. `label` is 1 to 3 plain words ("Front door", "Router", "Replies"). `icon` is an enum: `door, gear, route, inbox, outbox, eye, wrench, box, database, shield, terminal, search, plug, doc, globe, layers`.
  - `flow`: `{ subject: string, stops: { moduleId, caption: Captions }[] } | null`. `subject` is 1 to 4 words ("a web request"). 3 to 5 stops.
  - `steps`: 0 to 4 items `{ stepId, lines: [start, end], caption: Captions }`. `lines` is 3 to 8 lines.
  - `startHere`: 1 to 3 items `{ file, why }`. `why` at most 8 words.
  - `Captions = { beginner, developer, expert }`, each at most 15 words.
- Add `"video"` to `nexusStageSchema` in `src/contracts/nexus.ts` (check every switch or label map over the stages, for example in `src/features/nexus/`, and give it the label "Video script").
- `src/server/video/script.ts`:
  - `buildVideoPrompt(spec, files)`: give the model the overview, the source modules only (skip ids that start with `tests-` or `examples-docs-` and modules whose name starts with "Tests" or "Examples"), their description and file count, the flows, and each tour step (id, title, file, lines, the step's source lines with line numbers, at most 40 lines each). Tell it: plain words a non-developer knows; one idea per caption; at most 12 words per caption; Beginner has no jargon (no "prototype", "middleware", "dispatch", "memoization", "factory", "registry", "progressive disclosure"); Developer may name the real functions; Expert may be technical. Pick the 4 to 7 parts that a newcomer must know, ordered along the main flow. Pick the main flow as one real thing moving through the code (for a web framework: a request coming in, the router, a handler, the response). Pick 3 or 4 steps that best show the main flow, and inside each the 3 to 8 lines that matter most.
  - `generateVideoScript(spec, files)`: one `callJson` with `stage: "video"`, `reasoningEffort: "medium"`, `maxTokens: 12000`, model from the existing client (Nexus `auto`; do not change routing). Keep the done event's model in `model`.
  - `repairVideoScript(raw, spec, files)` (pure, exported, unit tested): drop parts whose `moduleId` is unknown or a tests/examples module, drop duplicates, keep at most 7; cut any caption to 15 words; label to 3 words; drop flow stops whose module is not a kept part, and set `flow` to null when fewer than 2 stops remain; drop steps whose `stepId` is unknown or whose file has no source; clamp `lines` inside the step's own range and the file length, and to at most 8 lines (keep the start); fill an empty depth caption from another depth; drop `startHere` files that are not in the repo, fill up to 3 from the first steps' files.
  - `fallbackVideoScript(spec, files)` (pure, exported, unit tested): `source: "fallback"`; parts from the first up to 6 source modules (icon by keyword in the name: entry/index/main -> door, app/core -> gear, rout -> route, request/input -> inbox, response/output -> outbox, view/render/template -> eye, util/helper -> wrench, cli/command -> terminal, else box); captions from the first sentence of the module description cut to 15 words; flow from `spec.flows[0]` steps mapped to kept parts (consecutive duplicates removed) or null; steps from the first 3 tour steps with source, first 6 lines of each range; startHere from the first 3 step files. It must work for a repo with 1 file and no flows (octocat/Hello-World).
  - Cache the result as `video-script.json` in `cacheDir(owner, repo, sha)` (see `src/server/analyze/store.ts`); do not cache a fallback.
- `src/app/api/video-script/route.ts`: `POST { owner, repo }` -> `{ script }`. Read the latest tour like `src/app/api/ask/route.ts` does. Return the cached script when present. On a Nexus error (429 or other), return the fallback with `{ script, notice: "<friendlyApiMessage>" }` and status 200, so the video still renders.

### 2. Renderer at 1920x1080 (client)

Replace the drawing in `src/features/video/` (`canvasDraw.ts`, `canvasScenes.ts`, `renderFrame.ts`, `prepare.ts`, `timeline.ts`, `codeWindow.ts`). Keep these public shapes so the dialog and the e2e script keep working: `prepareTour(...)` returning a `PreparedTour` with `timeline.totalMs`, `renderFrame(ctx, prepared, tMs)` as a pure function of time (no state between calls, so any frame can be drawn by seeking), `recordVideo`, `createCanvas`, `pickMime`, `extensionForMime`.

New `prepareTour(spec, code, script, depth)` returns scenes. Scene list and target times:

1. Title (6 s): repo name 112 px Instrument Sans 600, the tagline (56 px, at most 2 lines), a mono chip "177 files" (`spec.meta.fileCount`) at 40 px. Fade and rise 24 px in.
2. Big picture (1.2 s per part + 4 s hold): the parts as cards on a fixed grid that always fits the frame (1 to 4 parts: one row; 5 to 7: two rows). Each card: a 72 px line icon drawn with canvas paths (stroke 4 px, accent colour; no emoji, no images), the label at 48 px, and nothing else. Cards appear one by one (scale 0.92 -> 1 and opacity), and an arrow draws on (stroke-dash from 0 to full length over 600 ms) from each part to the next part in flow order. Caption at the bottom: the part's caption while it appears, then the tagline during the hold.
3. Main flow (2.8 s per stop + 2 s): same grid, the cards dim to 40 %. A solid accent dot (24 px, no glow) with a pill label of `flow.subject` (40 px) travels along the arrows from stop to stop (ease cubic-bezier(0.22,1,0.36,1)); the card it reaches lights up (accent border 4 px, full opacity) and the caption shows that stop's caption. Skip this scene when `flow` is null.
4. Steps (8 s each): zoom: the step's part card grows from its grid position to a header strip at the top (700 ms). Then a code panel shows only the script's 3 to 8 lines at 36 px JetBrains Mono with the line-number gutter (tertiary colour) and shiki colours (reuse `highlightFile` and `languageForPath` from `src/features/player/`). A highlight sweep (accent at 14 % opacity, left to right over 800 ms, then a 6 px accent bar in the gutter) marks the lines. Long lines: shrink the font down to at least 28 px to fit; then cut with "…". File path at 32 px mono above the panel. Caption at the bottom.
5. Summary (8 s): "Start reading here" at 72 px, the up to 3 files at 44 px mono, each with its `why` at 40 px secondary, appearing one by one; footer "Made with RepoTour, routed by Fireworks Nexus" at 40 px.

Rules for every scene:
- Caption band: bottom, 56 px Instrument Sans 600, warm-white, centred, at most 2 lines, max width 1600 px, on the page colour. Fade in 300 ms. Nothing in the frame is under 32 px except the progress bar.
- Crossfade 400 ms between scenes. A 6 px progress bar at the very bottom. A small "RepoTour" wordmark top-left at 32 px.
- Total 60 to 90 s: stretch the hold times when the total is under 60 s; never over 90 s.
- Colours and type from "Annotated source" in `AI-CONTEXT.md`: bg #0a0c10, panel #11151b, overlay #171c24, hairline #232a35, text #e8ecf1, secondary #a2adba, tertiary #6b7686, accent #5eead4. No glows and no radial gradients (remove the two that exist now). 24 px dot grid at 4 % on the background.
- Fonts: canvas must use the real `next/font` families. Read the family names from the CSS variables `--font-instrument-sans`, `--font-inter`, `--font-jetbrains-mono` on `document.documentElement` (getComputedStyle), and `await document.fonts.load(...)` for each size/weight used before the poster and before recording. Export a pure `fontStack(varValue, fallback)` helper.
- Put the layout math in a pure module (`src/features/video/layout.ts`): `gridFor(count)` returns card boxes; `fitsFrame(box)`; the scene timeline `buildScenes(script, prepared counts)` returns scenes with start and duration. No canvas in it, so it is unit tested.
- Depth: captions follow the selected depth. The video dialog's depth starts at Beginner every time it opens (independent of the player's depth); Developer and Expert stay as options in the dialog.

### 3. Dialog (`src/features/video/VideoDialog.tsx`)

- On "Make video": phase `preparing` says "Writing the video script with Nexus…", calls `/api/video-script`, then fonts, then `prepareTour`. If the reply has a `notice`, show one line "Nexus was busy, so this video uses a simpler script." in the done state.
- Bitrate 10 Mbps. Keep `data-video-phase`, `data-video-download`, the poster (draw it at the start of the big-picture scene + 3 s), Cancel and Escape behaviour as they are.
- After `prepareTour` resolves, expose `window.__repotourPreview = (tMs: number) => dataURL` (PNG of `renderFrame` at that time on a separate 1920x1080 canvas) and `window.__repotourScenes = scenes (kind, startMs, durationMs)`. These are test hooks for a frame sheet.

## Tests and checks (all must pass)

- `npm run typecheck`, `npm test`.
- Replace the old timeline and code-window tests with tests for the new pure modules: `repairVideoScript` (unknown module dropped, tests module dropped, caption cut to 15 words, lines clamped to 8 inside the step range, flow set to null under 2 stops, empty depth filled), `fallbackVideoScript` (express-like spec, and a 1-file spec with no flows gives a valid script with `flow: null`), `gridFor(1..7)` every box inside 1920x1080 with a 64 px margin and above the caption band, `buildScenes` (scene order, flow scene skipped when flow is null, total between 60 and 90 s for 1 to 7 parts and 0 to 4 steps), `fontStack`. Keep the mime tests.
- Do not run `npm run build` (a live demo serves the current `.next`); the reviewer builds. Do not start or stop any server.

Do not change Nexus routing, the model, the analysis pipeline, or the player. Do not read or print `.env.local`. No comments that describe what code does.
