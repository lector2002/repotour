# Droid on Nexus: build log

Every piece of RepoTour product code was written by Factory Droid running on Fireworks Nexus (`droid exec -m custom:nexus/auto`). Claude Code planned, reviewed, tested and committed.

| Time (UTC+7) | Task | Session id | Result |
|---|---|---|---|
| 2026-12-15 13:10 | Smoke test: reply READY | 32e99fe1-d16a-4914-8f53-2cfb9a3f39a0 | READY in 2.6 s |
| 2026-12-15 13:12 | 01 Scaffold, contracts, design tokens, landing | ea2fa234-ab70-4d06-b258-0608ae24c29f | Done in 5.6 min, 60 turns; typecheck, 12 tests, build pass |
| 2026-12-15 13:18 | 02 Ingest: refs HEAD, tarball, filters, imports, symbols, rank, cache, local source | dedf85c9-10ac-4fa5-b99e-6ae9157b3c21 | Done in 14.3 min, 155 turns; 67 tests; express 177 files 1.2 s, cache hit 21 ms |
| 2026-12-15 13:34 | 02b Ranking fix: ignore test imports, penalize CI/config | dedf85c9 (continued) | Done in 6 min; 76 tests; lib/*.js now top 10 |
| 2026-12-15 13:41 | 03 Nexus client, per-file analysis, SSE stream, Nexus panel | 43dd0bdd-ae59-4b64-90d2-7039cc940026 | Code complete after 16 min (111 tests, build pass); run ended on Nexus plan 429 (5-hour usage cap) during its own final checks. Smoke: 177 calls, routed to deepseek-v4p1-flash (162) and glm-5p3-flash (15) |
| 2026-12-15 15:01 | 04 Architecture, flows, tour script, depth retells, spec repair, /api/tour + fixes (upsert rows, API error banner, abort on cap, no broken saves) | c9ff8b2d-1f25-4a7f-bb9f-ed78b6fa4c81 | Done in 33 min, 147 turns; 125 tests; express tour: 8 modules, 4 flows, 13 steps |
| 2026-12-15 15:35 | 04b Module split: source by responsibility, max 2 support modules | c9ff8b2d (continued) | Done in 1.4 min; 128 tests; express: 7 source + 2 support modules, 11 steps over 8 modules |
| 2026-12-15 15:37 | 05 Tour player: map, code panel, step card, depth control, narration, transport, Nexus drawer | 7b044bc1-b9c7-4f38-a334-66394325b1b2 | Done in 19 min; 138 tests; reviewer browser test found map collapse and camera bugs |
| 2026-12-15 15:58 | 05b Player fixes: map width, camera after measure, phone layout, attribution + Playwright check | 7b044bc1 (continued) | Done in 8 min; check-player 22/22 PASS, confirmed by reviewer screenshots |
| 2026-12-15 16:07 | 06 Ask about this (API + UI + ref repair) and camera polish | 7b044bc1 (continued) | Done in 12.7 min; 149 tests; check-player 28/28; reviewer Ask round trip 1.9 s |
| 2026-12-15 16:21 | 07 Video export: canvas renderer, timeline, MediaRecorder, dialog | 3ddd627e-5448-46c6-aff7-a0699994225c | Done in 2.6 min; 161 tests; reviewer render: 90 s H.264 MP4 1280x720, 3.9 MB |
| 2026-12-15 16:29 | 08 E2E proof script, README, .env.example, aria labels and test hooks | 188cf3c0-0da5-4ccd-9651-09af56741007 | Done in ~9 min; typecheck + build pass |
| 2026-12-15 16:46 | 08b Stalled-job watchdog, GitHub fetch timeouts, SSE heartbeat, event-row overlap | 188cf3c0 (continued) | Done in 1.5 min; 167 tests |
| 2026-12-15 17:22 | 08c E2E wait fix for analyze mode, 'Tour ready' progress state | 188cf3c0 (continued) | Done in 1 min |
| 2026-12-15 17:26 | 08d Step card shows full long narration (own scroll) + check | 7b044bc1 (continued) | Done in 4 min; reviewer screenshot confirms |
| 2026-12-15 17:51 | R2-1 Big repos: main package detection (fastapi picked `docs_src`), split any module over 15% of files by folder, name token and import clusters | 30051591-242f-4f61-927c-27011eddc2e4 | Done in 6 min, 33 turns; 173 tests; offline check: express, flask, fastapi max module share 15% (was 58%, 62%, 73%) |
| 2026-12-15 17:57 | R2-2 Full Nexus replay: summary cache keeps the routed model, tokens and time; cache hits emit `cached` file rows; replay has no cap; panel lists every row with the model at every width | 9bdbff88-110d-477a-9229-d1a0b8e425d4 | Done in 1.6 min, 43 turns; 178 tests |
| 2026-12-15 17:59 | R2-1b Readable split names (skip hidden folders, no repeated base, humanized, word-boundary cut, unique) + "Open models only, routed by Nexus Auto." in the Nexus panel | 30051591 (continued) | Done in 1.1 min; 184 tests |
| 2026-12-15 18:01 | R2-3 Voice-off pace: beat timing (4 to 11 s per step), step segment fill, sentence-by-sentence reveal, faster map camera | b1f703e9-fe32-4c77-9efe-e396482ec4be | Done in 5.6 min, 127 turns; 185 tests; reviewer probe: steps advance every 8.5 to 11 s (was about 27 s); reviewer found the map camera stuck on the overview during playback |
| 2026-12-15 18:10 | R2-3b Camera regression: per-frame progress moved out of Player state, TourMap memoized, autoplay camera check | b1f703e9 (continued) | Done in 1.8 min; check-player 33/33; reviewer probe: scale 0.976 on every step |
| 2026-12-15 18:12 | R2-1c Leftover doc examples get the "Examples & docs" base, not "Code" (found on the real fastapi run) | 30051591 (continued) | Done in 1.1 min; 186 tests |
| 2026-12-15 18:14 | R2-4 Phone 390 px: icon top bar with Make video, map/card/code/Ask stack, 5-line narration clamp with More, solid sticky transport, wider phone camera, phone checks | 58c6bc53-a525-4b98-a4ba-f10596f4b9c2 | Done in 7.9 min, 73 turns; check-player 45/45; reviewer screenshots: usable at 390 px, step counter overlaps the dots |
| 2026-12-15 18:22 | R2-5 Cinematic opening screen: headline, one input, 4 chips, looping "RepoTour explains RepoTour" preview from a static fixture | 6e827719-0882-43cb-9c14-1939c4f16bea | Done in 5.4 min, 95 turns; 186 tests; reviewer screenshots: phone input collapsed, preview too small |
| 2026-12-15 18:28 | R2-2b Player drawer showed each call twice (running + done, same id): settled events only, one per id | 9bdbff88 (continued) | Done in 0.5 min; reviewer probe: 177 rows (was 353), no console errors |
| 2026-12-15 18:29 | R2-5b Landing: 48 px input at every width, larger preview with readable map labels | 6e827719 (continued) | Done in 9 min, 203 turns; 189 tests; reviewer screenshots confirm |
| 2026-12-15 18:38 | R2-4b Phone step counter no longer overlaps the dots | 58c6bc53 (continued) | Done in 1.8 min; check-player 47/47 |
