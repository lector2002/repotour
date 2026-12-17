# AI Context

> Updated: 2026-12-17
> Level: Small
> Status: active

## Project
RepoTour: paste any public GitHub repo and get an interactive, narrated guided tour (architecture map, highlighted real code, depth slider, Ask, explainer video). Fireworks Ultra-fast Buildathon, Indie track. Deadline 2026-12-21 07:59 UTC.

## Current State
Working end to end on 6 repos (e2e 13/13 each, real Nexus). Polish round 1 done (big-repo module split, full Nexus replay, voice-off beats, phone layout, opening screen). Owner: open models only; publish to public lector2002/repotour. Code is written by Factory Droid on Nexus; Claude Code plans, reviews, tests and commits. Log: `output/droid-log.md`.

## Feature Map
- Landing > repo input - `src/app/page.tsx`
- Analysis > live Nexus panel - `src/features/nexus/`, `src/app/api/analyze/route.ts`
- Tour > player (map, code, narration, depth, ask) - `src/app/tour/[owner]/[repo]/page.tsx`, `src/features/player/`
- Tour > video export - `src/features/videorepo/` (timeline, overlay, stage view: the virtual repo scene drawn frame by frame), `src/app/video-stage/[owner]/[repo]/` (stage page, reads the scene on the server), `src/server/video/` (render job: capture, ffmpeg; no voice), `src/app/api/video-render/`, `src/app/api/video-file/`
- Tour > simple virtual repo - `src/contracts/simpleScene.ts` (scene JSON), `src/server/simple/scene.ts` (Nexus prompt, repair, cache), `src/features/simpleworld/` (part kinds, layout, Three.js world, page UI), `src/app/simple/[owner]/[repo]/` (draws a missing scene on the first visit), `scripts/simple-scene.ts`; opened from the tour top bar ("Virtual repo")

## Key Files
- `src/contracts/` - zod schemas: TourSpec, NexusEvent, etc.
- `src/server/ingest/` - tarball fetch, filters, imports, symbols, ranking, cache
- `src/server/nexus/` - OpenAI SDK client on Nexus, JSON validation + retry
- `src/server/analyze/` - per-file summaries, architecture, flows, tour script, depth, validation

## Commands
- Run: `npm run dev`
- Test: `npm test`, `npm run typecheck`; browser checks `BASE_URL=... node scripts/check-player.mjs` and `node scripts/check-states.mjs`; e2e `node scripts/e2e.mjs expressjs/express local/self`

## Decisions
- 2026-12-15: HEAD sha from `github.com/<o>/<r>.git/info/refs` (no token, no API rate limit); tarball from codeload by sha.
- 2026-12-15: File cache in `cache/` (no SQLite native builds on Windows).
- 2026-12-15: Nexus `auto` routes per request (seen: deepseek-v4p1-flash, glm-5p3); model read from `response.model`. Use large `max_tokens`: reasoning tokens count.
- 2026-12-15: Import edges and line ranges are computed in code; model output is repaired against real files.
- 2026-12-15: Repos with 150+ files: any module over 15% of files is split by folder, name token, import clusters (`src/server/analyze/splitModules.ts`). Smaller repos keep the model's modules.
- 2026-12-15: Summary cache stores the original call (model, tokens, ms); entries without it are re-called. Replays show every call.
- 2026-12-15: Owner: open models only, routed by Nexus Auto. Do not add closed-model keys or change routing.
- 2026-12-16: Explainer video is scene-based at 1920x1080: title, "In one picture" story, big picture (max 5 parts), main flow, 3 to 4 code steps with one focus line, start-here summary. Scene text from one Nexus `video` call (cached `video-script.json`, versioned); voice from Kokoro-82M (open, local, kokoro-js fp32) cached as WAV per depth; Beginner by default. Preview hooks `window.__repotourPreview/__repotourScenes`; sheets with `scripts/video-frames.mjs`, full renders with `scripts/video-record.mjs`.
- 2026-12-16: Owner: cap fallback. Nexus `auto` stays the first route; on a Nexus 429/usage cap the call and the rest of the cap window go to `FALLBACK_*` (OpenDesign, `deepseek-v4.1-flash`). Events carry `provider`; the UI labels such calls "DeepSeek via OpenDesign (Nexus at its cap)" (`src/features/nexus/provider.ts`), never Nexus.
- 2026-12-16: The video is a low-poly 3D world (Three.js) rendered on the server: headless Chromium opens `/video-stage/...`, calls the deterministic `window.__stage.frame(t)` per frame on the GPU (`--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist`, about 28 ms per 1080p frame), ffmpeg encodes H.264 + AAC; cached MP4 per depth/voice/script version. About 70 s per render with cached script and voice. In dev the stage must load from localhost: run dev with `RENDER_ORIGIN=http://localhost:<port>` (Next blocks 127.0.0.1 as cross-origin in dev). Sheets with `scripts/stage-frames.mjs`, full renders with `scripts/video-record.mjs`. The 2D preview hooks and `video-frames`/`video-clip` scripts are gone.

- 2026-12-16: Owner: the video must be simple. Flat 2D canvas stage (no Three.js, no GPU flags needed): title, overview (envelope travels the row once), one scene per tile (lit, 1.1x, others dimmed), recap, end card; 60 to 90 s; one shared plan (`src/features/videoflat/plan.ts`) gives captions and voice lines; every box stays in the 8% safe area (unit test). Sheets: `node scripts/stage-frames.mjs sheet <owner> <repo>` (one frame per scene, 960 px cells). Replaces the 3D decision above.
- 2026-12-16: Owner picked A, "tiny world". The video is a fixed-camera low-poly Three.js world (`src/features/videoworld/`): a house, a road and a cut-away building with one prop per tour step in one row (max 5). Each step's icon maps to one of 8 roles (`roles.ts`: start, route, read, transform, store, send, config, test), and each role has one prop with one action (`props.ts`). Story: the world builds, the letter (or a page for terminal tools) leaves the house, one beat per step where only that prop moves, then the parcel goes back along the road into the house, then an end card with the repo name and the credit. On-screen text is only 1 to 3 word labels and the end card. 45 to 90 s. Subtitles: a `.vtt` beside each MP4 (`/api/video-file?kind=vtt`), off by default in the player. MP4 suffix `-world`. A unit test keeps every object and label inside the 8% safe area for 1 to 5 steps. Sheets: `node scripts/stage-frames.mjs sheet <owner> <repo>` (2 or 3 frames per beat). Replaces the flat decision above.

- 2026-12-17: Owner: "Look at os visualizer, we want something that level", "The 3D one" (OS Visualizer 3D, SharmanGhube/OS-Miniproject; notes `output/mockup/gap3d.md`). Mockup on branch `lector2002/repo-world-mockup`: a virtual repo where a request travels through stations (front row request path, back row response path), presets, play/step/back/reset/speed, req/res panel, plain-words log, code card, middleware lab with undo. Code places are found by text search in the cached files, never stored as line numbers. Waits for the owner before other repos or a merge.

- 2026-12-17: Owner on item 231: "voice is so bad, we need something more visual and easy to understand", "but the shape look good". The explainer video is the virtual repo scene played step by step (`src/features/videorepo/`): opening card, the whole row, one beat per step (the active part lights up, the ball moves along one arrow, the step's `say` as a 72 px caption on a dark band), closing card with the model credit; silent, 41 to 47 s, no depth, no voice, no subtitles file. MP4 `video/simple-<generatedAt>.mp4`. Kokoro, the Nexus `video` script call and the tiny world are removed. The tour's browser voice stays but is off unless `voice=1`. The demo server must run with `RENDER_ORIGIN=http://127.0.0.1:4460` (the render origin otherwise falls back to port 4000). Replaces the video decisions above.

## Visual direction: "Annotated source" (round 3, 2026-12-15)
One direction for every screen (landing, analysis, status, 404, player, drawer, dialogs, video canvas). A dark editor that reads like annotated source: graphite surfaces, warm-white text, one accent for one job (the current step and the one primary action), code as the hero. No glows, no neon, no glass.
- Signature: the line-number gutter. Mono gutter numerals mark position on every screen: landing "01 Paste a repo / 02 Nexus reads it / 03 Take the tour", analysis stages "01 Read files / 02 Map modules / 03 Write the tour", the player step number ("06") beside the step title.
- Type: display "Instrument Sans" 600 (headings, tracking -0.02em), body Inter 400 16/1.6, JetBrains Mono for code, paths, numbers and data only. Scale 12 / 14 / 16 / 20 / 28 / 40 / 64 px; nothing under 12 px; at most 4 sizes per screen; labels in sentence case, no ALL-CAPS micro-labels.
- Colour roles: bg #0a0c10; panel #11151b; overlay #171c24; hairline #232a35; overlay border #2e3744; text #e8ecf1; secondary #a2adba; tertiary #6b7686; accent #5eead4 (at most about 10% of a screen); error #f87171; recorded/warning #fbbf24; success #4ade80; second routed model #a78bfa. Syntax colours unchanged.
- Spacing 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64; page gutters 24 desktop, 16 phone; panel padding 20 desktop, 16 phone.
- Surfaces: three levels only (page, panel, overlay); radii 8 controls, 12 panels, 16 overlays; panels use an inset hairline, not a border; shadow only on overlays (0 16px 48px rgba(0,0,0,.6)); at most two levels of nesting; a 24 px dot grid at 4% on the map and the landing background.
- Motion: 120 ms (hover, press), 240 ms (panel swap), 480 ms (map camera), one easing cubic-bezier(0.22,1,0.36,1); transform and opacity only; no global transition, no looping animation except the landing preview and streaming rows; reduced motion is instant.
- Tap targets: 44 px for primary controls on phone, 24 px minimum for anything clickable.

## Avoid
- Never read or print `.env.local`. Public repo: github.com/lector2002/repotour (`origin`, branch `main`); push as lector2002 with `GH_TOKEN=$(gh auth token -u lector2002)` and `-c credential.helper= -c "credential.helper=!gh auth git-credential"`; never switch the active gh account.
- No code copied from earlier projects (buildathon rule).

## Last Session
- Done 2026-12-15: milestones 1-4 (ingest + per-file analysis, tour spec, player + Ask, video export); e2e proof in `output/proof/<owner>__<repo>/`.
- Done 2026-12-15 round 2: polish items 1-5, e2e express + local/self 13/13, proof in `output/proof/polish/`.
- Done 2026-12-16 round 3: bug hunt (`output/bugs.md`, 20 bugs, all fixed) and the "Annotated source" redesign on every screen (R3-1 to R3-9), independent review before and after (`output/round3/review-*.md`), checks: `scripts/check-player.mjs`, `scripts/check-states.mjs` (new), e2e.
- Done 2026-12-16 video round: explainer video rebuilt (Droid V1 to V6, `output/video/`), independent non-developer review twice.
- Done 2026-12-16 3D video: Droid V7 to V9b, then Claude-written fixes after the Nexus monthly cap (see `output/droid-log.md`); all 8 cached repos render 80 to 88 s at 1080p with voice.
- Done 2026-12-16 fallback: Claude-written OpenDesign fallback (see `output/droid-log.md`); live chalk/chalk analysis (37 fallback calls, 85 s), Ask on Express, chalk video; checks green. Proof in `output/fallback/`.
- Done 2026-12-16 simple video: owner said the 3D video was too complicated; replaced by a flat 2D row of icon tiles with one moving envelope, one sentence per scene (Claude-written, see `output/droid-log.md`). Sheets in `output/video/flat/`.
- Done 2026-12-17: Express virtual repo mockup (dense 3D world and middleware lab), rejected by the owner as too dense; code only on branch `lector2002/repo-world-mockup`, not in main. Card and proof in `output/mockup/`.
- Done 2026-12-17: owner rejected the dense mockup; simple version at `/simple/[owner]/[repo]` with 9 part kinds, opened from the tour (branch `lector2002/virtual-repo`, PR https://github.com/lector2002/repotour/pull/1, not merged; the dense `/world` mockup stays on its own branch): a model writes a small scene JSON (`simple-scene.json` in the cache, gitignored) with `scripts/simple-scene.ts owner/repo`; generated for Express, FastAPI and chalk. "Show details" opens inline with the request state and the real code lines of the step (record version 3), with no link to `/world`. Proof in `output/simple/`.
- Done 2026-12-17: PR #1 (virtual repo) merged. Silent virtual-repo video and tour voice off by default on branch `lector2002/visual-video` (Droid W1, W1b); proof in `output/visual/`.
- Pending: owner review of the silent video PR. More repos. ripgrep (Rust) has a fresh tour since round 3.
- Blocker: Droid and the app share one Nexus plan with a rolling 5-hour usage cap (hit once at 06:57 UTC) and a monthly cap (reached 2026-12-16, resets 2026-12-23 00:00 UTC).
- Demo (it was found down at the start of round 3, cause unknown): `npm run build`, then `next start -p 4460` started through WMI (`Invoke-CimMethod Win32_Process Create` with `cmd.exe /c node node_modules\next\dist\bin\next start -p 4460 > output\server-4460.log`) so it outlives the agent session, + `tailscale serve --bg --https=8460 http://127.0.0.1:4460` (since 2026-12-17: a server started by a worker session died with it, and another project's test server takes 127.0.0.1:4000); stop with `tailscale serve --https=8460 off` and stop the node process on port 4460.
