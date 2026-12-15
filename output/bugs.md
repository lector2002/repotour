# RepoTour bug hunt, round 3 (2026-12-15)

Method: Playwright probes on the live production build (`output/round3/probe*.mjs`), a fake Nexus that always answers 429 "usage limit reached" behind a second server on port 4010, one real fresh analysis (spf13/cobra, Go), and the independent design review (`output/round3/review-before.md`). "Judge" = a judge can hit it in a 5-minute try.

| # | Bug | How to reproduce | Judge | State |
|---|---|---|---|---|
| B1 | The map camera crops the map: at step 6 only 4 of 14 nodes are fully inside the frame, nodes are cut at the edges, edges run off-frame. Same on cobra step 1 ("Flag gr…" cut). | `/tour/expressjs/express?step=6` at 1440x900 or 390x844 | yes | fixed (R3-4, R3-5): every module inside the frame at steps 1, 6, 13; check fails on the old build |
| B2 | The module popover is clipped by the map frame (text runs under the right edge; on phone the file list is cut). | Click a module on the map | yes | fixed (R3-4): popover in a portal inside the viewport, bottom sheet on phone; check-player |
| B3 | Narration and Ask answers show raw Markdown backticks (`` `Object.defineProperty` ``). | step 6, Expert; ask any question | yes | fixed (R3-1): inline code rendered, stripped for voice and video; unit tests + check-player |
| B4 | Opening Ask squeezes the code panel to one header line; long Expert narration is cut mid-line with no scroll cue (1440x900). | step 6, Expert, click "Ask about this" | yes | fixed (R3-4): code panel keeps 280 px with Ask open (was 257 px); narration scrolls with a fade |
| B5 | Missing or private repo: the error shows in a teal (success) box inside the Nexus panel, with "Preparing analysis… 0 / ?", four zero stats, "Waiting for the first event…", and no way to retry or try another repo. Same for a repo over 60 MB (torvalds/linux). | `/tour/lector2002/this-repo-does-not-exist-zz9` | yes | fixed (R3-3): status screen by error kind with the form pre-filled and ready-made tours; check-states |
| B6 | Any unknown URL shows the default white Next.js 404, the only light screen in the app. | `/nope/page` | yes | fixed (R3-3): dark 404 with the form; check-states |
| B7 | Nexus 5-hour cap: the run stops with "Nexus usage limit reached. Try again in 90 min." and no way forward, although ready-made tours exist. | Fresh repo while Nexus is capped (fake Nexus on 4010) | yes, if the cap hits during judging | fixed (R3-1, R3-3): cap screen offers the ready-made tours; verified on the real cap (`output/round3/after/20-real-nexus-cap-*.png`) |
| B8 | A repo with no source files (octocat/Hello-World) still runs the pipeline and calls Nexus with 0 files ("Summarizing 0 files 0 / ?"). | `/tour/octocat/Hello-World` | plausible | fixed (R3-1): stops before any Nexus call; unit test |
| B9 | The SSH clone URL `git@github.com:owner/repo.git` (what the GitHub "Code" button copies by default for many users) is rejected as invalid. | Paste it on the landing page | plausible | fixed (R3-1): unit tests |
| B10 | Landing bad-URL error is drawn in the teal accent (success colour), not as an error. | Type `not a repo`, press Start tour | yes | fixed (R3-2): red message, aria-invalid; check-states |
| B11 | Phone tap targets under 24 px: step dots 8x6, "Ask about this" 94x16, "More" 30x16 (measured by the reviewer). | 390x844 player | yes on phone | fixed (R3-5): every player button at least 24 px, primary controls 44 px; check-player |
| B12 | The "React Flow" attribution overlaps map nodes (desktop and phone). | Any tour | yes | fixed (R3-2, R3-4): attribution bottom-right, never over a module; check-player |
| B13 | A lost connection during analysis (phone locked, Wi-Fi blip, server restart) shows "Connection lost." as a final error while the browser silently reconnects and the run goes on. | Stop the server during `/tour/expressjs/express?analyze=1`: the page shows "Analysis stopped" and "Connection lost."; when the server returns, the stream reconnects and the run finishes 20 s later (`output/round3/probe/b13-*.png`). | plausible on phone | fixed (R3-1): "Connection dropped. Reconnecting…" while the stream retries, then the run finishes; unit test and the same server-stop test (`output/round3/after/21-reconnecting-desktop.png`) |
| B14 | GitHub answers other than 404 (429 rate limit, 5xx) surface raw: "GitHub refs request failed (429)". | Read from `head.ts` / `tarball.ts`. Inferred, not reproduced (no GitHub API is used, so a rate limit is unlikely). | unlikely | fixed (R3-1): plain messages; unit tests |
| B15 | Loading a tour shows only "Loading the tour…" on an empty page (4.6 s on slow 3G). | Throttled network, `/tour/expressjs/express` | yes on slow network | fixed (R3-3): player skeleton while loading; check-states |

| B16 | Found during the redesign: the replay stage rail stayed on "Starting…" while 177 calls streamed in. | `/tour/expressjs/express?analyze=1` | yes | fixed (R3-5): unit tests fail on the previous code |
| B17 | Found during the redesign: the map edges were hidden behind the nodes. | `/tour/expressjs/express?step=6` | yes | fixed (R3-5): check-player edge and zoom check (added with the fix; there was no build with this bug to run it red on) |
| B18 | Found while reading the final labels: Escape does not close the `Make video` dialog or the `Nexus run` drawer; the dialog backdrop then blocks every click behind it. | Open either, press Escape | yes (keyboard) | fixed (R3-7): Escape closes both and returns focus; check-player fails on the old build, 88/88 on the new |
| B19 | Found on a fresh BurntSushi/ripgrep run: near the end the analysis sentence falls back to "Fetching the repo from GitHub." | Fresh analysis of any uncached repo, last 10 s | yes | fixed (R3-9, R3-9b): keeps "Reading N files…"; unit tests fail on the previous code |
| B20 | Same run: stages 02 and 03 say "Starting…" for 10 to 20 s while they work. | Same | yes | fixed (R3-9): "Working…"; unit test fails on the previous code |

## Improvements for the first 30 seconds

| # | Improvement | State |
|---|---|---|
| I1 | Analysis screen says what is happening and how long: one sentence at the top ("Reading 53 files with open models through Nexus. About a minute."), recorded runs say they replay a real run. | done (R3-3) |
| I2 | When Nexus is capped or a run fails, offer the ready-made tours (express, fastapi, flask, RepoTour) right there. | done (R3-3), seen on the real cap |
| I3 | Example chips on the landing page name the real repos and say they open instantly. | done (R3-2) |
| I4 | Each tour page has its own browser title ("expressjs/express tour · RepoTour") for shared links. | done (R3-2) |

## What held up

- URL forms: trailing slash, `.git`, `/tree/<branch>/<dir>`, `/blob/<branch>/<file>`, `#readme`, `?tab=`, `www.`, `http://`, surrounding spaces all open the right tour. gitlab.com, a bare owner and an empty input get the hint.
- URL state: `?step=999` clamps to the last step, `step=0`, `-3`, `abc` go to step 1, an unknown depth falls back to Developer, reload keeps step, depth and voice.
- Back and forward: steps replace the URL, so Back leaves the tour (like a video player). Not a bug.
- Repo name case: `Expressjs/Express` opens the cached tour (the Windows file system is case-insensitive; on Linux this would start a new analysis: fragile, not judge-reachable on this demo).
- Go: spf13/cobra (53 files) analyzed fresh in 25 s, 7 modules, 13 steps.
- Very large repo: fastapi (1,310 files) is capped to 400 and works; torvalds/linux stops at the 60 MB limit (message covered by B5).
- Video on a long tour: capped by design at 10 steps and 90 s.
- Ask with an empty question: Send is disabled.
- Slow 3G: landing input visible in 0.5 s, tour map in 4.7 s.
- Retry after a failed run starts a new job (failed jobs are not reused).
- No page errors in the browser console during the probes.
- Autoplay with the voice on reads each step in full (step 1 of Express: 28 s); with the voice off steps advance in about 11 s. By design.
- The landing page is plain HTML and CSS: without JavaScript the hero is fully visible; on slow 3G it is fully visible after 2.7 s.

Rust: BurntSushi/ripgrep (142 files) analyzed fresh on the final redesign in 42 s, 9 modules (`output/proof/round3/after/22-*`, `23-*`).

Not tested: a real GitHub rate limit, a real Nexus cap in the middle of a run (the cap was seen live at the start of a run and with a fake that answers 429 from the first call), a monorepo with workspaces, a real phone (390 px in a desktop browser).
