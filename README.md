# RepoTour

RepoTour turns any public GitHub repository into an interactive, narrated guided tour: an architecture map, a sequence of steps over real source, and narration that changes with the depth you pick. Paste `owner/repo`, wait for the analysis, then walk the code. It is built for people who need to understand an unfamiliar codebase quickly: new contributors, reviewers of a dependency, engineers evaluating a library, and anyone who would rather watch a code tour than read a README.

RepoTour runs on open models only, routed by Nexus Auto. It holds no closed-model credentials.

## Quick start

```bash
npm install
# copy .env.example to .env.local, then fill in the three Nexus values
npm run dev
```

Open http://localhost:4000 and paste a repository, for example `expressjs/express`. `local/self` tours the checkout RepoTour is running from.

Required environment (server only, never exposed to the browser):

```
FIREWORKS_API_KEY=...
NEXUS_BASE_URL=...
NEXUS_MODEL=auto
```

## How it works

```
GitHub tarball ──► ingest ──► per-file analysis ──► architecture ──► flows ──► tour steps ──► depth retells ──► player
   (cache/)         filter      (low effort,          (high effort)   (high)    (high effort)   (medium effort)   map + code
                    rank       concurrent, capped)                                                              + narration
```

1. **Ingest.** Resolve `HEAD`, download the tarball, drop vendored, binary, minified, lock and oversized files, build a regex-based import graph (JS/TS, Python, Go, Ruby, Rust), rank files, keep at most 400. The main package is the top folder named like the repo (else the folder with most source files, docs and examples excluded), so `fastapi/` wins over `docs_src/`. Everything is cached under `cache/<owner>__<repo>/<sha>/`.
2. **Per-file analysis.** Each file gets a role, one plain sentence, and its most important symbols. These calls are cheap and run 16 at a time with low reasoning effort.
3. **Architecture, flows, tour.** One hard call groups files into modules and writes the overview, one finds 2 to 4 execution flows, one writes the ordered tour steps that point at file line ranges. A validator repairs bad ranges and module ids before anything is saved. In repos with 150 files or more, a deterministic pass splits any module above 15% of the files by folder, then file-name token, then import clusters, so a big repo never ends with one giant "Other" node (fastapi: largest module 59 of 400 files, was 291).
4. **Depth.** Each step is retold for Beginner and Expert while Developer is the original text, so the depth slider changes wording, not code.
5. **Player.** `@xyflow/react` draws the module map with a dagre layout, shiki highlights the code, speech synthesis can read the narration (off by default; turn it on with the Voice button), and the transport, depth control, Ask box and Nexus drawer sit on top. Each step plays as a 4 to 11 second beat: the camera moves, the step segment fills and the narration lights up sentence by sentence. At phone width the map, narration, code and Ask stack, with the controls fixed at the bottom.

## How it uses Nexus

RepoTour talks to Fireworks Nexus through the official `openai` SDK, pointed at `NEXUS_BASE_URL` with model `auto` (or whatever `NEXUS_MODEL` says). The server keeps one client, sends `response_format: json_schema` built from the zod contracts, and validates every reply before it is used.

- **Routine calls** (per-file summaries) use `reasoning_effort: "low"`, `max_tokens: 4000`, 16 concurrent.
- **Hard calls** (architecture, flows, tour script) use `reasoning_effort: "high"` and up to 24k output tokens.
- **Depth retells** and **Ask** use `reasoning_effort: "medium"`.
- **Routing is read from the response**: `response.model` is what the panel shows, so you see exactly which model `auto` picked for each call (`deepseek-v4p1-flash` and `glm-5p3-flash` in the recorded express run).
- **Live panel.** The analysis stream (SSE at `/api/analyze`) publishes one event per call with stage, label, routed model, tokens and ms; the panel shows totals, calls per model and the event list.
- **Recorded runs.** Events are saved next to the tour in `cache/`, so a second visit replays the full recorded run (every call with its routed model, tokens and time, marked "recorded run") in about 5 seconds instead of spending calls. Per-file summaries are cached by content with their original call record; a reused summary shows as a `cached` row with the model that first produced it.
- **Open models only.** `NEXUS_MODEL=auto` lets Nexus pick among open models per call; RepoTour adds no closed-model keys and does not override the routing.
- **Fallback at the Nexus cap.** Every call goes to Nexus `auto` first; when Nexus answers with a usage cap (429), the call and the rest of that cap window go to the OpenAI-compatible fallback in `FALLBACK_BASE_URL` / `FALLBACK_API_KEY` (model `FALLBACK_MODEL`, default `deepseek-v4.1-flash`, provider name `FALLBACK_PROVIDER`, default `OpenDesign`), and the panel labels those calls "DeepSeek via OpenDesign (Nexus at its cap)", never Nexus.
- **Errors.** A 429/usage cap becomes a calm message with the reset time; validation failures retry once with the schema error appended; transport errors retry once.

At build time, RepoTour product code was written by Factory Droid running on Nexus (`custom:nexus/auto`) until the Nexus monthly cap on 2026-12-16; the fixes after that and the cap fallback were written by Claude Code. Claude Code planned, reviewed and tested throughout. The log is in `output/droid-log.md`.

## Video export

The **Make video** dialog renders the virtual repo on the server into a silent 30 to 60 second 1920x1080 MP4: the same scene and Three.js figures as `/simple`, played step by step with no sound. Each part lights up as the ball moves, one plain sentence per step is drawn at the bottom of the picture, and the opening and closing cards name the repo and the model. Headless Chromium draws each frame and ffmpeg encodes it. There is no audio, no music and no subtitle file; the captions are in the picture.

## Libraries

- `next`, `react`, `react-dom` — App Router app
- `@xyflow/react`, `@dagrejs/dagre` — module map and layout
- `shiki` — syntax highlighting
- `motion` — UI transitions
- `zod` — contracts and model reply validation
- `openai` — Nexus client
- `tar` — tarball extraction
- Dev: `typescript`, `tailwindcss`, `@tailwindcss/postcss`, `vitest`, `playwright`, `tsx`

## Built during the buildathon

Everything in this repository was written from December 15, 2026 on for the Fireworks Ultra-fast Buildathon (Indie track): ingest and ranking, the import graph, the Nexus client and event stream, the analysis pipeline, the depth retells, the player (map, code panel, narration, transport), Ask about this, the Nexus drawer, the canvas video export, the Playwright proofs and this README. The polish round added the big-repo module split, the full Nexus replay, voice-off beats, the phone layout and the opening screen with its looping preview.

## Limits

- Public GitHub repositories only (plus `local/self`); no private repos, no GitLab.
- About 400 files per repo, 200 KB per file, 60 MB per tarball; the rest is filtered or dropped.
- The import graph is regex-based: it follows common import forms, not full language resolution, so a few edges are missing or approximate.
- Narration audio is off by default in the player; turn it on with the Voice button or `?voice=1`.
- Nexus has a rolling usage cap; a large repo can exhaust it, and the app then stops with a reset time instead of saving a partial tour.
- Split module names come from folders and file names ("Tests: req +1", "Examples & docs: dependencies +3"), not from the model, so they are accurate but plain.
- The looping preview on the opening screen is a static fixture of RepoTour's own tour, not a live render.

## Proof

`node scripts/e2e.mjs expressjs/express` against a running server (`BASE_URL`, default http://localhost:4000) writes numbered screenshots, the downloaded video and `result.json` per repo to `output/proof/<owner>__<repo>/`.
