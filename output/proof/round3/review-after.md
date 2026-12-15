# RepoTour UI second look, after the redesign (round 3)

Reviewer: independent. Evidence: `output/round3/after/*.png` (both widths), live production build at localhost:4000 (Playwright probes in `output/round3/critic/probe2.js` to `probe4.js`), my first critique `review-before.md`. No src edits; no Send question, Render or new analysis.

Rule used: "resolved" only when a screenshot or the live app shows it. Evidence labels: measured = computed in the live DOM; seen = in a screenshot.

Overall: a large step forward. The app now reads as one product (graphite surfaces, sentence-case labels, red/amber/violet semantic colours, one status layout, a sheet language on phone). The map and phone chrome are better but still not clean, and the redesign introduced a few new defects, mainly squeezed heading tracking, a popover that covers the narration, and overlays on the phone map strip.

---

## Status of the earlier findings

| ID | Finding | Status | Evidence |
|---|---|---|---|
| H1 | Map cropped, cluttered, off-centre, dim | Partly | Seen (09/10 desktop): layered 3-column layout, all 13 nodes visible, inactive nodes now readable (label about #e6edf3 on #131a24, file counts dim but legible), active node has a clear ring. Not resolved: the layout sits in the upper 55% of the frame (nodes y 237 to 600 in a 72 to 804 frame) so about 200px is empty below; between columns 2 and 3 about 20 edges cross and end in C-shaped loops at the right of column 3 (the "Response API / Request API / Application Core" nodes look like they have hairy borders); 5 test nodes are still shown separately; "React Flow" is still drawn inside the map (desktop bottom-right, and on phone over the "1 file" of Application Core). On phone the strip is zoomed so that left nodes are cut ("ptance", "1"). |
| H2 | Popover clipped by map frame | Partly | Seen 13 desktop and phone: no longer clipped. Phone is now a bottom sheet (good). Desktop is a floating card that opens over the narration and code card, hiding the active narration text and code lines 516 to 517 (seen: card at x 728 to 1028 on top of the right column). It has a close X. It should not cover the content that the step is about. |
| H3 | Narration and Ask answer clipped mid-line | Partly | Seen 09/10: with Ask closed the narration fits and the code card has a stable full height (lines 516 to 528 all visible on step 6): resolved. Seen 15 desktop: with Ask open the narration is still cut at a hard edge ("visible and replaceable, and that lazy getters such as req.ip depend" half-hidden, only a faint fade) and the Ask answer cut at the last line "lib/request.js:521-527" with no scroll cue; the code card is fully covered by the Ask panel. Phone Ask is a sheet that covers the whole lower area (resolved for phone). |
| H4 | Phone tap targets and chrome | Mostly resolved | Measured (phone 390): Make video 40x44, "More" 43x44, step segments 24x24 (meets WCAG 2.5.8 at the minimum, below the 44px guidance), Nexus chip and link button no longer in the sub-44 list, play 44+. Dock is two rows (progress, then prev/play/next/voice), still 150px high but the depth control moved out of it; no longer a 3-row dock. Still: the floating "Ask about this step" pill sits on top of the code (covers lines 5 and 6, 09 phone), "Voice" is an icon only with no state text, and the icon-only header buttons (link, video) have no visible labels. |
| H5 | Phone: map takes the first screen | Mostly resolved | Seen 09 phone: map is a 320px strip (36% of 844 before: about the same height, 320 css px), but narration title now starts at y 480/2 = 240 css px instead of 333, the depth control is in the narration card, and the first code lines show above the dock. Not fully resolved: after step 1 narration there is a large blank gap between 5 lines of text and "More", and the code card shows about 6 lines, half-hidden behind the Ask pill and dock. |
| H6 | Error, 404, loading | Resolved | Seen 07 desktop/phone: dark centred status layout, red icon + red left rule + "Nothing was spent.", repo form pre-filled, example chips. Seen 08: dark custom 404 with "404" gutter number, back link and form. Seen 03: full-layout skeleton of the player (map block, narration lines, code lines, dock), no layout jump expected. Residual (see N8): on the error page the input truncates the failed repo ("...does-not-ex"), and the button stays pale mint as if disabled. |
| M1 | No type scale, mono caps labels | Mostly resolved | Measured on tour page (both widths): 12, 13 (code), 14, 16, 20, 28 px only; labels are sentence case ("Calls", "Tokens in", "Recorded run"). Remaining: 12px mono is used for 306 text nodes, which is a lot of small text on phone (no phone upscaling: sizes identical at both widths); the hero font size and the "01" step number are outside the list. |
| M2 | Nexus panel generic, truncated | Resolved | Seen 05/06 desktop and 16 phone: one summary sentence ("176 calls, 2 open models, 29.7 s"), one stacked proportion bar, full model names in a dot legend, violet for the exception model, amber "Recorded run" chip, rows with dimmed directory plus bold filename, right-aligned numbers, no clipped latency ("674 ms" fits on phone). Residual: the two numeric columns have no header (see N5). |
| M3 | Landing hero generic; form errors | Partly | Seen 01/02 desktop: glow is gone; input is 56px; the error is red with icon and red border (resolved); chips now name real repos ("expressjs/express") plus "Ready-made tours open instantly"; a 3-step 01/02/03 list sits under the form. Not resolved: the hero is still a left slogan plus right preview card (the layout a judge has seen before); the heading is tracked so tightly that it reads as one lump (see N1); the left column is top-heavy (starts y 150) while the preview is centred (y 290 to 650), so the two columns do not share an axis; about 110px of empty space under the steps; on invalid input the Start tour button still fades to a pale mint that looks disabled (02). No proof sentence with real numbers under the fold. |
| M4 | Player top bar and dock hierarchy | Mostly resolved | Seen 09 desktop: "Make video" is now the one outlined primary, "Nexus · 177" a live chip with a status dot, Copy link icon only, depth control moved into the narration card, a single-row 64px dock with SVG chevrons. Residual: the dock progress is one thin 5px bar (the 13 segments are invisible hit areas, 82x24), so there are no visible step ticks and the "gutter rail" idea is not expressed in the player; the segment bar has `Go to step N` buttons that are not visible as such; "Voice on" is 12px text in the corner. |
| M5 | Flat, uniform surfaces | Mostly resolved | Seen: three clear levels (page #0a0c10, panels, overlays with border and shadow), consistent radii, borderless call rows with hairlines, bottom sheets on phone. Residual: the nested rounded-box recipe remains on landing (window card, map box, code box) and in the Nexus card. |
| M6 | Motion | Partly | Measured: no running animations on the tour page (`document.getAnimations()` empty), so the infinite pulse is gone (resolved). Not verifiable from stills: map camera move, code-band slide, narration cross-fade; I cannot confirm the hero motion exists. The dock progress bar does move on play. Not resolved by evidence: no "defined motion" is visible. |
| M7 | Code panel details | Mostly resolved | Seen 10: path shows dir dim + filename bright ("lib/**request.js**"), line numbers readable (#6b7686-ish by eye, not measured), highlight band spans the full card width, comment tokens coloured, "Lines 521-527" chip. Residual: long lines still run off the right edge with no fade (Readme.md line 8, 09 desktop, and "<source media=..." on phone). |
| M8 | Video dialog | Mostly resolved | Seen 17/19 desktop, 18 phone: close is an X, the duplicated depth picker is gone, the description states the cost ("Renders in this tab ... About 90 s; keep the tab visible"), a real first-frame poster shows in the finished video, phone uses a bottom sheet with Cancel. Residual: the finished state still shows a spinner and raw browser controls on top of the poster (19: spinner at centre over "Request API", the controls bar overlaps the lower-third caption); "MP4 · 90 s" still uses a dot separator. |

Summary: resolved 2 (H6, M2); mostly resolved 7 (H4, H5, M1, M4, M5, M7, M8); partly 5 (H1, H2, H3, M3, M6); not resolved 0.

---

## New problems introduced by the redesign

### HIGH

None that block the main task. The nearest to high is N1 (it affects every heading).

### MEDIUM

**N1. Negative tracking collapses word spaces in headings (all screens, both widths).**
Seen: "Start with the big picture" renders as "Startwith the big", "Lazy gettersonthe request", "176 calls, 2open models, 29.7s", "We could not open this repo", "Askabout this step", landing headline "codebase explain" with almost no gap. The tracking set for the 56px hero (about -0.03 to -0.04em) is applied to 20px and 28px headings too. Why it matters: it looks like a rendering bug in the first element a judge reads, and hurts legibility (WCAG 1.4.12 text spacing intent). Fix: tracking by size: 56 to 64px display -0.02em; 28px -0.01em; 20px and below 0; set `word-spacing: 0.04em` on display headings; check with the heading font actually loaded (the heading face seems to have narrow spaces).

**N2. Desktop popover covers the content it describes (player desktop 1440).**
Seen 13: the card opens at the node's right and sits over the narration text and top code lines. Fix: anchor the popover inside the map frame only (placement left or bottom of the node with `boundary` = map container, max-width 260px), or show the module info inline in the map footer (a 56px bar at the bottom of the map: name, description, file list). Do not float over the right column.

**N3. Phone map strip: controls and attribution overlap nodes (player phone 390).**
Seen 09/13 phone: the fullscreen button (40x40) sits on "Response API 1 file" ("1 fi[ ]"), "React Flow" overlaps the "1 file" of "Application Core", and nodes are cut at the left. Fix: remove the attribution inside the strip (or put it in the fullscreen view only), move the fullscreen button to the top-right corner outside the node area with 8px margin, and fit the strip to the active node plus its direct neighbours with 16px padding.

**N4. Phone: floating "Ask about this step" pill hides code (player phone, step 1 and others).**
Seen 09: the pill (about 150x45 css px) sits over lines 5 and 6 of the code card; the code card shows only about 6 lines above the dock. Fix: dock the Ask entry in the transport sheet or as a full-width 44px row between narration and code; or give the code card `min-height: 40vh` and put the pill outside the code card (bottom-right above the dock with 16px margin and a fade behind it).

**N5. Call lists have unlabelled numeric columns (analysis, Nexus drawer; desktop and phone).**
Seen 05/06/16: right-aligned "346 | 2.1 s" with no header, so "tokens" vs "latency" is guessable only from the earlier "Tokens in/out" line. Also the first row of the drawer mixes a cache message ("Cache hit for express...") with file rows. Fix: 12px header row "Call, Tokens, Time" in #6b7686 above the list; add `title`/aria-label "tokens" on the number; show the cache row as a note above the list.

**N6. The gutter-rail concept is partly applied (all screens).**
Seen: numbered 01/02/03 vertical lists on landing, analysis and the 404 "404" gutter exist, but the player has a plain thin progress bar (no ticks), and the rail never runs the full height as the single unifying device. Why: the "memorable" element I proposed is present only as small list decoration, so the app is cleaner but still not distinctive; the hero is still a slogan with a preview card. Fix: in the player, render the dock progress as 13 visible ticks (2px wide, 12px high, active teal, visited #a2adba), and on landing run a 1px vertical rule from the logo to the steps list with the same numbered markers.

**N7. Analysis done state has no visible next action (analysis desktop and phone).**
Seen 06 desktop: all three steps show check marks, the summary says "176 calls", but nothing on screen says "Open the tour". The live DOM did contain an "Open the tour" link once (it appeared at about 8 s in my probe), but it was not in the viewport/in the screenshot and in a second run (12 s) it was not found, so I could not measure its placement. Fix: when complete, show a 56px mint "Open the tour" button directly under the 3-step list (above the Recorded-run card), plus auto-focus it; keep it present as long as the page is visible.

### LOW

**N8. Error page: the pre-filled input truncates the failed repo; the button reads as disabled (07 desktop and phone).** "lector2002/this-repo-does-not-ex" is cut at 340px. Fix: input `flex:1`, `min-width:0`, allow the form to be 560px wide on the status layout; keep the button at full #5eead4 (the pale tint reads as disabled).

**N9. Hero composition (landing desktop).** Headline is 3 lines with the orphan "itself." (clamp the width to 12ch or reduce to 56px); left column top-aligned vs preview centred; 110px dead space below. Fix: `align-items:center` on the hero grid and put the steps list inside the left column under the chips.

**N10. Count mismatch during replay (analysis desktop 05).** The step row says "84 / 177 calls" while the summary says "83 calls" in the same frame (desktop), and phone says 85 vs 84. A judge who reads closely sees the numbers disagree. Fix: derive both from one number in the same render.

**N11. Dock voice control and header icons are label-less (player, both widths).** "Voice on" at 12px on desktop; on phone it is an icon with no visible state. Fix: icon change (speaker / speaker-off) plus `aria-pressed`, tooltip "Narration voice".

**N12. Narration card header is crowded (player desktop).** The big "01" (28px mono, dim) plus a 2-line title plus a 3-segment depth control in one row; the title wraps ("Start with the big / picture") because the control takes 270px. Fix: depth control on its own row below the title at widths under 1500px, or reduce to 13px segments of 76px.

**N13. Video finished state shows a spinner over the poster and a caption overlapped by browser controls (19 desktop).** Fix: render the player without the loading spinner once the blob URL is set (`preload="auto"` and `poster`) and add 48px bottom padding to the poster frame.

**N14. Placeholder contrast and phone code font (landing, player).** Input placeholder still looks about 3:1 (unmeasured); code on phone is 13px, same as desktop, causing right-edge cuts ("Express Logo" src="https:" cut). Fix: placeholder #8a96a5; allow horizontal scroll with a right fade on code lines.

---

## Still high or medium after this round

High: none.

Medium:
1. H1 (partly): map still has edge clutter, upper-heavy layout, "React Flow" inside the frame, phone strip cropping.
2. H2 (partly): desktop popover covers narration and code.
3. H3 (partly): with Ask open on desktop, narration and answer are still cut with no scroll cue.
4. M3 (partly): landing hero composition, button still reads as disabled on invalid input, no proof under the fold.
5. M6 (partly): hero motion not evidenced.
6. N1: negative tracking collapses word spaces in headings on every screen.
7. N2: desktop popover covers content.
8. N3: phone map strip overlays.
9. N4: phone Ask pill hides code.
10. N5: unlabelled numeric columns.
11. N6: the gutter rail is not carried into the player.
12. N7: analysis done state has no visible next action.

Not tested: video render, new analysis, Send question (budget rule); motion between steps (stills only); contrast of dimmed text and placeholder (not computed).
