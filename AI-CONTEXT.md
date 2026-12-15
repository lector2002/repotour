# AI Context

> Updated: 2026-12-15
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
- Tour > video export - `src/features/video/`

## Key Files
- `src/contracts/` - zod schemas: TourSpec, NexusEvent, etc.
- `src/server/ingest/` - tarball fetch, filters, imports, symbols, ranking, cache
- `src/server/nexus/` - OpenAI SDK client on Nexus, JSON validation + retry
- `src/server/analyze/` - per-file summaries, architecture, flows, tour script, depth, validation

## Commands
- Run: `npm run dev`
- Test: `npm test`, `npm run typecheck`

## Decisions
- 2026-12-15: HEAD sha from `github.com/<o>/<r>.git/info/refs` (no token, no API rate limit); tarball from codeload by sha.
- 2026-12-15: File cache in `cache/` (no SQLite native builds on Windows).
- 2026-12-15: Nexus `auto` routes per request (seen: deepseek-v4p1-flash, glm-5p3); model read from `response.model`. Use large `max_tokens`: reasoning tokens count.
- 2026-12-15: Import edges and line ranges are computed in code; model output is repaired against real files.
- 2026-12-15: Repos with 150+ files: any module over 15% of files is split by folder, name token, import clusters (`src/server/analyze/splitModules.ts`). Smaller repos keep the model's modules.
- 2026-12-15: Summary cache stores the original call (model, tokens, ms); entries without it are re-called. Replays show every call.
- 2026-12-15: Owner: open models only, routed by Nexus Auto. Do not add closed-model keys or change routing.

## Avoid
- Never read or print `.env.local`. Public repo: github.com/lector2002/repotour (`origin`, branch `main`); push as lector2002 with `GH_TOKEN=$(gh auth token -u lector2002)` and `-c credential.helper= -c "credential.helper=!gh auth git-credential"`; never switch the active gh account.
- No code copied from earlier projects (buildathon rule).

## Last Session
- Done 2026-12-15: milestones 1-4 (ingest + per-file analysis, tour spec, player + Ask, video export); e2e proof in `output/proof/<owner>__<repo>/`.
- Done 2026-12-15 round 2: polish items 1-5, e2e express + local/self 13/13, proof in `output/proof/polish/`.
- Pending: video polish ideas, more repos.
- Blocker: Droid and the app share one Nexus plan with a rolling 5-hour usage cap (hit once at 06:57 UTC).
- Demo: `npm run build`, then `npm start` as a detached process on 4000 + `tailscale serve --bg --https=8460 4000`; stop with `tailscale serve --https=8460 off` and stop the node process on port 4000.
