# V4: Fixes from the non-developer review

Same repo and rules as V1 to V3 (their code is in the working tree). Do not run `npm run build`, do not start or stop servers, do not read `.env.local`, do not change Nexus routing. No comments that describe what code does.

An independent reviewer watched the Express video (frames at 390 px and the narration) as a non-developer. Verdict: they get "a visitor asks, a page comes back", but NOT that Express is code that developers use to build a website's server. "Request" and "reply" are never shown, "Front door" and "Shared tools" are vague, the code scenes are unreadable texture at phone size, and the summary confuses. Fix these:

## 1. New "In one picture" scene, right after the title (script version 3; ignore older caches)

- Script field `story`: `{ actor: string (1 to 3 words, e.g. "A visitor", "You"), actorIcon: "person" | "phone" | "terminal" | "laptop", input: string (at most 6 words, e.g. "asks for a web page"), output: string (at most 6 words, e.g. "gets the page back"), caption: Captions }`. `caption.beginner` says who uses the project and for what, in plain words ("Developers use Express to build the part of a website that answers visitors.").
- Scene (about 7 s, plus voice): left, the actor icon (160 px) with the actor label (48 px); right, a server box with the repo name and the box icon; an arrow draws from left to right with the `input` label above it (48 px), a small accent dot travels along it; then an arrow draws back right to left with the `output` label below it. Caption band shows `caption`. Spoken line key `story`, after `title`.
- Prompt: the `tagline` must also say who uses it ("A toolkit developers use to …"). Fallback: actor "Someone", actorIcon "person", input "uses it", output "gets a result", caption from the tagline.

## 2. Plainer parts

- At most 5 parts (keep the ones on the main flow first). Prompt: each part caption names a concrete example of what it does for the actor in the story ("Reads what the visitor asked for, like the page address"), no vague words ("helpers", "tools", "background", "everyone loads"). Labels use the story's words where they fit ("Reads the request", "Sends the page").
- Flow subject must be the story's input in noun form ("the visitor's request").

## 3. Code scenes readable on a phone

- Each step gets `focusLine` (a line number inside its lines) and `callout` (at most 5 plain words, e.g. "picks the code to run"). Repair: clamp `focusLine` into the step's lines; fallback the first non-blank line; cut `callout` to 5 words.
- Show at most 5 lines: the focus line plus up to 2 lines before and 2 after, inside the step's lines. Font 56 px, shrink to fit down to 40 px, then cut with "…". No extra dimmed context lines. Non-focus lines at 45 % opacity; the focus line full opacity with the highlight sweep.
- A callout: a pill (accent border 3 px, 44 px text, overlay background) below the code panel, right-aligned to the panel, with a 4 px accent line that draws from the pill to the end of the focus line. Caption band stays.

## 4. Summary

- Heading "Want to read the code? Start here" at 64 px. Files: path at 52 px mono, `why` at 44 px secondary, at most 3 rows; footer "Made with RepoTour, routed by Fireworks Nexus" at 40 px fixed at y 1000.
- No caption band in the summary scene (the voice still speaks it). Nothing may overlap the footer.
- `startHere` prefers code files over Readme/docs; a Readme may be the third entry at most.

## 5. Checks

- Tests: repair for `story` (fallback, word cuts), `focusLine` clamp, `callout` cut, max 5 parts; narration order now `title, story, part-*, flow-*, step-*, summary`; the code window helper returns at most 5 lines centred on the focus line inside the step; summary layout never reaches y 960; `buildTimeline` total still 60 to 90 s with the story scene and voice.
- `npm run typecheck` and `npm test` pass.
