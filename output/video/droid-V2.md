# V2: Explainer video, second pass

Same repo and rules as V1 (read `output/video/droid-V1.md` for the context; the V1 code is in the working tree, not committed). Do not run `npm run build`, do not start or stop servers, do not read `.env.local`, do not change Nexus routing. No comments that describe what code does.

A reviewer rendered frame sheets for expressjs/express and BurntSushi/ripgrep. The pipeline works (70 s, 1920x1080, plain captions). Fix these, in order:

## 1. Steps must follow the main flow, with real lines

Problem: steps can only be tour steps, and Express has no tour step on the request path (`app.handle`, the router), so the video shows "Lazy getters" and "Compile the etag setting". In ripgrep the model picks 2-line ranges, so a large panel shows 2 lines.

- Script `version: 2` (old cached `video-script.json` with version 1 must be ignored and regenerated).
- A step is now `{ file, lines: [start, end], title, caption: Captions }`. `title`: at most 6 plain words ("The app receives a request"). No `stepId`.
- Prompt: for every file of the flow stops' modules and of the tour steps (at most 12 files, source files first by `score`), send an outline: each line that defines a function, method, class, struct, enum, impl, or an `x.y = function` assignment, as `line| text`, at most 40 lines per file; plus the tour step excerpts as now. Ask for 3 or 4 steps, one per main-flow stop where possible, in flow order, each the 4 to 8 lines that show what that stop does (usually a function's first lines).
- Repair: drop steps whose file has no source; clamp to the file; make every step 4 to 8 lines (extend the end, then the start, inside the file); drop exact duplicate ranges; cut `title` to 6 words. Fallback steps: the same shape, from tour steps.

## 2. Big picture and flow layout

Problem: labels are cut ("Starting Poi…", "Incoming R…", "Page Templ…"), cards and icons are small and sit in the middle third of the frame, arrows are 1 px hairlines that cross the grid diagonally.

- Order the parts along the main flow (flow stops first, in order, then the rest) and lay them out as a snake: row 1 left to right, row 2 right to left. 1 to 4 parts: one row. 5 to 7: two rows (row 1 gets the first ceil(n/2)). Arrows join only consecutive parts in that order, so every arrow is short, straight and never crosses a card.
- Cards fill the frame: use the full width between 96 px margins and the full height between the wordmark (y 120) and the caption band (y 880). Gaps 64 px between cards for the arrows. Icon 120 px, stroke 6 px. Label 48 px, wrapped to at most 2 lines; never truncate with "…"; shrink the label to 40 px only if 2 lines still do not fit.
- Arrows: 5 px, colour #6b7686, a 20 px arrowhead, drawn on with the dash animation. During the flow scene the arrow the dot travels turns accent.
- Flow scene: the dot (28 px, accent, solid) moves along the arrows only; its pill label (`flow.subject`, 40 px) sits above the dot and never covers a card label.

## 3. Step scene

- Header strip: the part icon (64 px) and the part label (48 px), left; the file path at 32 px mono, right. Below it, the step `title` at 64 px Instrument Sans 600. Remove the old tour step title.
- Code panel sized to its content (no empty space), centred between the title and the caption band. Font 44 px JetBrains Mono; shrink to fit the longest line down to 32 px, then cut with "…". Show one dimmed (50 %) context line above and below the step lines when the file has them. Highlight sweep as now on the step lines only.

## 4. Title and summary

- Title: 64 px between the repo name and the tagline, 48 px between the tagline and the files chip.
- Summary: "Start reading here" at y 200; the files from y 340 with 170 px per row (path 48 px mono, `why` 40 px secondary below it); footer "Made with RepoTour, routed by Fireworks Nexus" fixed at y 990. Nothing may overlap the footer (cut `why` to 1 line).

## 5. Checks

- Unit tests (layout is pure, no canvas): `snakeOrder` and `gridFor(1..7)`: every card inside the frame with 96 px margins, between y 120 and 880, no two cards overlap, every arrow joins horizontally or vertically adjacent cards; label wrapping helper never returns "…" for labels up to 3 words of 14 letters at 48/40 px (use a fixed-width measure stub); summary rows never reach y 950 for 3 files; repair makes every step 4 to 8 lines and ignores version 1 caches.
- `npm run typecheck` and `npm test` pass.
