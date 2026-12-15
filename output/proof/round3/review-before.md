# RepoTour UI critique, round 3 (before)

Reviewer: independent, did not build it. Evidence: all screenshots in `output/round3/before/`, live app at localhost:4000 (tour page at 1440x900 and 390x844, module popover reproduced), `src/app/globals.css` (read only), a Playwright probe (`output/round3/critic/probe.js`, `contrast.js`, `popover-*.png`). No AI-budget actions were used.

Job of the product in one line: a judge pastes a repo, then within 5 minutes understands the architecture and trusts the narration and the Nexus routing proof.

Evidence labels: measured = computed in the live DOM; seen = visible in a screenshot; guess = inference.

## What the app is today (seen)

One dark theme (#07090d bg, #0d1117 surface, #131a24 raised, #1e2733 border, #5eead4 teal accent), Inter + JetBrains Mono, rounded cards with 1px borders, teal glow on the focused node. It is tidy and consistent in tokens, but it reads as the default "dark dev-tool with teal accent" look: near-black, neon teal, glows, pill chips, mono ALL-CAPS micro-labels. A judge who has seen ten hackathon demos will not remember it. The three most memorable things the product has (the map, the highlighted code, the live routing log) are all rendered small, dim or cropped.

Measured type sizes in the player (count of text nodes): 12.5px mono x791 (code), 11px mono x285 (log/labels), 10px mono x17, 9px x1, 11px/12px/14px/16px/20px Inter. There is no scale: 9, 10, 11, 12, 12.5, 14, 16, 20 are all in use.

---

## HIGH

### H1. The architecture map is cropped, cluttered and off-centre (player, desktop and phone)
- Seen: desktop step 1 and step 6. The map is panned so the active node sits at left-centre, nodes are cut at the left edge (step 6: "View Rendering", "Internal Utilities" bleed off), edges run off the right edge, and 5 to 8 long bezier curves cross at one point. Step 1 labels read "Tests: req +1", "Examples & docs: stati...", "Tests: fixtures" (cut at the bottom). Inactive nodes are near invisible (dimmed to roughly 35% by eye; opacity on the parent so my text-contrast check could not read it, so unmeasured).
- Seen: the "React Flow" attribution overlaps node "Tests: fixtures" (desktop) and node "27 files" (phone).
- Why it matters: the map is the first thing the eye lands on in the player (largest, left, brightest-edged) and it is the "wow" of the product. Right now it looks like a graph-library default dump, and the first step of Express shows the test folders, not the architecture.
- Fix: (1) call fitView with padding 0.15 and re-fit on resize; never leave a node outside the frame. (2) Lay out as left-to-right layers (entry, core, leaf), edges as orthogonal or very shallow curves, stroke 1px at 25% opacity, only the active node's edges at 1.5px teal 80%. (3) Inactive nodes: opacity 0.7 minimum, border #2a3646, label #b4bfcc (about 9:1), not whole-node opacity. (4) Cap visible nodes at 8; fold tests/fixtures into one "Tests" node. (5) Hide or move the React Flow attribution to bottom-right at 9px outside the node area (`proOptions={{hideAttribution:true}}` is allowed for the free tier only if you credit elsewhere; the footer is fine).
- Principle: hierarchy (one focal point), Gestalt proximity/continuity, signal-to-noise.

### H2. Module popover is clipped by the map frame (desktop and phone)
- Seen (reproduced, `critic/popover-desktop.png`, `popover-phone.png`): click a node; the popover opens to the node's right and is cut by the map's right edge ("Creates the Express application factory" runs under the border; phone shows 3 lines cut mid-word, file list "index.js / lib/express.js" cut off).
- Why: the only drill-down on the map looks broken.
- Fix: render the popover in a portal with Floating UI flip/shift and 8px viewport padding, max-width 280px; on phone present it as a bottom sheet (full width, 16px radius top, 16px padding) above the transport dock. Surface #131a24, border #2a3646, shadow 0 12px 32px rgba(0,0,0,.5).
- Principle: Nielsen heuristic 4 (consistency, no broken affordance); platform: popovers must stay inside the viewport.

### H3. Narration and answer text are clipped mid-line with no cue (player desktop; Ask answer)
- Seen: step 6 Expert: the narration ends with "behavior when the property is accessed through proxies or copied objects" cut in half at the card edge; the Ask answer ("...before the first request is ever") is cut the same way; the code card below is squeezed to one visible header line "lib/request.is" with "Line 521-527" half hidden at the bottom edge. On step 1 the code panel is cut at line 17 at the bottom of the viewport.
- Why: the core promise is "narrated tour"; text that stops mid-sentence reads as a bug, and the real code (the thing judges want to see) loses its space when Ask opens.
- Fix: give the right column a three-row grid `grid-template-rows: auto minmax(0,1fr) auto` with narration at max 40% height, an inner scroll with a 24px bottom fade mask (`mask-image: linear-gradient(#000 calc(100% - 24px), transparent)`), and "Ask about this" becomes a collapsed 44px bar at the bottom that opens as an overlay sheet over the code card instead of pushing it. Keep code card min-height 280px at 900px viewport height.
- Principle: visible affordance of scroll (NN/g "scrolling and attention"); WCAG 1.4.10 spirit (no loss of content).

### H4. Phone: tap targets and chrome fail (player, phone 390)
- Measured: step dots 8x6px (13 of them, 359px area), "Ask about this" bar 94x16, "More" 30x16, depth buttons 78x25, header icon buttons 36x36. WCAG 2.2 AA 2.5.8 needs 24x24 minimum; Apple HIG says 44x44, Material 48x48. Step dots and the "More" and Ask targets fail even 24px.
- Seen: the transport dock (3 rows tall on phone) permanently covers about 200px (24%) of the 844px viewport and the code panel runs under it with a hard cut, no fade. The Nexus icon in the header is an unlabelled node glyph, indistinguishable from "map".
- Fix: step dots become a single progress bar plus "6 / 13" text and swipe left/right on the narration card; depth control gets 44px high segments; "More" and "Ask" become 44px-high rows with padding 12px 16px; dock: one row only (prev, play, next, "6/13") at 56px, depth and voice move into a "Tour options" sheet or the header overflow; add `padding-bottom: calc(56px + env(safe-area-inset-bottom))` on the scroll area and a 16px gradient fade above the dock. Label the header icons with `aria-label` and, on phone, show "Nexus" as a 36px chip with text.
- Principle: WCAG 2.2 SC 2.5.8, Apple HIG touch targets, Fitts's law.

### H5. Phone: the map takes 500px before the story starts (player, phone)
- Seen: the map card is 640px high at DPR2 (about 320 CSS px, 38% of viewport) and the narration title starts at y=665 (CSS 333). Narration shows 5 lines then "More", then the code starts at y=1180 (CSS 590). The user has to scroll for any code on step 1.
- Why: on phone the first screen should be: which module + what it says + the highlighted code. The map is a context cue there, not the content.
- Fix: phone map becomes a 120px strip (module breadcrumb or mini-map with active node only), expandable on tap to a full-screen sheet. Narration collapsed at 4 lines is fine; put the code directly after it.
- Principle: progressive disclosure; content-first mobile layout.

### H6. Error, 404 and loading screens break the product (desktop and phone)
- Seen 404: Next.js default white page, "404 | This page could not be found." on white (#fff) with black text. It is the only light screen in a dark app and the biggest visual break a judge can hit by editing a URL.
- Seen error ("Repo not found or private"): the message is shown inside the Nexus panel as a teal-bordered box (teal = success colour), under a heading "Analysis stopped" with the progress label still "Preparing analysis... 0 / ?" and four zero stats and "Waiting for the first event...". No red, no recovery action, no input to try another repo. It looks like a normal in-progress state.
- Seen loading: `/tour/...` shows only "expressjs/express" and "Loading the tour..." in the top-left of an empty black page, 11px/14px text, for the whole wait.
- Why: judges test failure on purpose (bad URL, private repo). These are the cheapest screens to make memorable.
- Fix: one shared `StatusScreen` layout: centred column max-width 480px, the RepoTour mark 24px, title 28px/600, one sentence 16px #8b98a8, then the repo form (same component as landing) pre-filled with the failed repo, and 3 example chips. Error colour #f87171 on #2a1215 bg with border #5b2227 (contrast of #f87171 on #07090d about 7.6:1, guess from palette, verify), icon plus text, not colour alone. Hide the Nexus panel when there are zero events; show "Nothing was spent" if true. Custom `not-found.tsx` in dark theme with the same layout and "Back to RepoTour". Loading: skeleton of the player (map block, narration lines, code lines, dock) using the real layout at 100% so there is no layout jump.
- Principle: Nielsen 9 (help users recover from errors), NN/g error-message guidelines, designing-all-states.

---

## MEDIUM

### M1. No type scale; mono caps micro-labels everywhere (all screens)
- Measured: 9, 10, 11, 12, 12.5, 14, 16, 20 px in use on one screen. The 10px mono "23 files", 10 to 11px mono ALL-CAPS "CALLS / TOKENS IN / ROUTED TO / EVENTS / DEVELOPER / RECORDED RUN / FILE / DEPTH", 9px attribution.
- Why: sizes are too close together to build hierarchy and the caps-mono label above everything is a recognisable generic-AI pattern. 10px is also below a comfortable reading size at 390px.
- Fix: scale (rem, 1.25 ratio, anchored at 16): 12 (label, mono, sentence case or 0.06em caps at most for 3 labels), 14 (secondary), 16 (body), 20 (card title), 28 (page title), 56 to 64 (hero, tracking -0.03em). Code stays 13px / 1.6. No size under 12px except the attribution. Drop caps from most labels: "Calls", "Tokens in", "Developer".
- Principle: modular scale, typographic hierarchy; anti-slop list (small label above every heading, ALL-CAPS labels).

### M2. Nexus panel: the proof-of-routing is the product's differentiator but is the weakest-looking screen (analysis pages, drawer)
- Seen: four equal stat tiles (176 / 187.8k / 27.1k / 29.7 s) in tiny 10px labels, two bars where one is 173 vs 3, and 176 identical event rows, each repeating the truncated model name "deepseek-v4p1-flash-101..." (illegible, the same on every row), token count in blue-grey mono, latency, a check. The status dot is grey on "complete". The "RECORDED RUN" chip is the only honest-labelling element and is tiny.
- Seen phone drawer and analysis: latency is clipped ("674 m", "1.1", "1.6") because the row overflows by a few px, and the row wraps to three lines.
- Why: "big-number stat rows" and "grid of identical cards" are the generic pattern; and the one thing judges must understand (which open model handled which call, why) is hidden by truncation.
- Fix: lead with one sentence at 20px: "176 calls, 2 open models, 29.7 s." Then a single stacked proportion bar (the 2 models, labelled full names, legend below, not a row of truncated names). Event list: drop the model column when it equals the dominant model; show it only for the exception (glm-5p3-flash), as a coloured 6px dot plus name. Rows: 36px, no border (divider hairline #1e2733 only), time right-aligned with `font-variant-numeric: tabular-nums`, `min-width:56px`, `white-space:nowrap`. Make the recorded-run chip 12px with a 1px amber (#fbbf24 at 20%) outline so it reads as a caveat, not as success teal.
- Principle: data-ink ratio (Tufte), truthful labelling, NN/g on truncation.

### M3. Landing: a competent but generic hero, and the form is smaller than the preview (desktop 1440, phone)
- Seen: a radial teal glow top-centre, headline 56px Inter semi-bold tight tracking, a 4-chip example row, and a glass-ish preview card with glow on the right. The page is 900px tall with the content in the middle 360px; the top-left logo is 14px mono with a dot (no mark), and there is nothing below the fold to say what makes it different (3 audiences levels, Nexus, video).
- Seen: the input placeholder `https://github.com/owner/repo` is #4b5563-ish on #0d1117 (looks about 3:1, unmeasured, this is a placeholder so it is exempt from 1.4.3 but should still be legible); button "Start tour" is a pale mint #5eead4 with black text, flat; hover and bad-URL state fades the button to 40% mint (looks disabled), while the error line below the input is 12px teal, not red (see 02-landing-bad-url): an error shown in the success colour.
- Seen: the preview autoplays (progress bar fills) which is good, but the headline "Watch any codebase explain itself." is a slogan; the sub-copy is at 16px #8b98a8 on 3 lines at 40ch, fine.
- Fix: error text 14px #f87171 with an icon, input border #f87171, `aria-describedby`; keep the button at full strength when invalid and say why in the message. Increase the input to 56px height, 16px text (prevents iOS zoom), button 56px, 12px radius. Move the preview up so the hero is vertically balanced (hero block top at 18vh not 31vh) and add one proof row under the fold: real numbers from the Express run ("13 steps, 176 calls, 2 open models, 90 s video") as one sentence, not a stat-tile row. Replace the glow with a flat tone and a faint grid (see direction below).
- Principle: Fitts and Hick on the single primary task; WCAG 1.4.1 (colour alone) and 3.3.1/3.3.3 for error identification.

### M4. Player top bar and transport hierarchy (desktop)
- Seen: top bar: "RepoTour" bold, repo name mono, hash chip, and on the right three ghost pill buttons "Nexus", "Copy link", "Make video" all identical. The two features judges must see (Nexus and Make video) are as quiet as Copy link. Transport: tiny prev and next ghost icons (arrows are text glyphs "←" "→" at 14px, not icons), a 44px mint play circle, 13 segmented 80x6 bars, "Step 1 / 13" at 12px mono. Below, depth control as a 78px-per-segment pill and "Voice on" pill at the far right edge.
- Why: the dock is 108px high on desktop for four controls; the depth control (a headline feature) sits in the bottom-left corner with 11px text.
- Fix: one primary action in the header ("Make video", mint outline 36px), "Nexus" as a live chip with a status dot and call count ("Nexus 176"), "Copy link" icon-only with tooltip. Move depth into the narration card header (segmented control, 13px, 32px high) because it changes that card's content. Dock: 64px, one row. Replace "←"/"→" with 20px SVG chevrons (stroke 1.75).
- Principle: visual hierarchy, proximity (control next to what it controls), icon consistency.

### M5. Surfaces and elevation are flat and uniform (all screens)
- Seen: every container uses the same recipe: #0d1117 fill, 1px #1e2733 border, 16px radius, and nested rounded boxes inside rounded boxes (Nexus card > stat tile > event row; landing preview card > map box > code box). Glows are used for focus (node, preview), the drawer is a blurred overlay, and dialogs are the same colour as the page with a faint border.
- Why: no elevation language, so the eye cannot tell page, panel, overlay. Borders on everything is a "grid of identical cards" signal.
- Fix: 3 surfaces only: page #07090d, panel #0d1117 with no border (inset hairline `box-shadow: inset 0 0 0 1px rgba(255,255,255,.04)`), overlay #131a24 with `0 16px 48px rgba(0,0,0,.6)` and a 1px #2a3646 border. Radii: 8 (controls), 12 (panels), 16 (overlays) only. Max nesting depth two; event rows lose their borders.
- Principle: elevation by surface then border then shadow; consistent radius scale.

### M6. Motion: constant ambient motion, no choreographed moment (all screens)
- From CSS (read): a global `transition` on `*, ::before, ::after` for colour, bg, border, shadow, opacity, transform at 180ms; `tour-pulse` infinite 2.6s box-shadow animation (animates box-shadow, a paint-heavy property, on the active node); `landing-rise` 360ms translateY(14px) entrance; `preview-fill` 3.2s. Reduced-motion is handled (good).
- Seen: no step-to-step transition evidence (the screenshots show stills); the video render screens swap content abruptly.
- Why: a looping glow pulse plus a global transition on every element is the "entrance animation and glow on everything" pattern, and the global transition can make layout-adjacent properties feel laggy (guess, not measured). The memorable motion a judge should see (the map camera moving to the next module, code lines highlighting, narration text swapping) is not defined.
- Fix: remove the global `*` transition; apply 120ms to interactive states only. Replace `tour-pulse` with a static 2px teal ring on the active node (no loop). Define 3 motion tokens: 120ms (hover/press), 240ms (panel swap), 480ms (map camera `fitView` duration) all with `cubic-bezier(0.22,1,0.36,1)`. On step change: map camera pans 480ms, then the code highlight band slides (transform, 240ms), narration cross-fades 160ms. Keep reduced-motion = instant.
- Principle: motion with purpose, animate only transform/opacity.

### M7. Code panel: the best-looking part, but with default-looking details (player)
- Seen: syntax colours are good (blue 9.7:1 for headings, orange 9.8:1), the highlighted range has a 3px teal left bar and teal-tinted rows, line numbers are dim and the "line 8-47" chip is mint. But the line numbers are very low contrast (unmeasured, looks about 2.5:1), the file name "Readme.md" is 12px in a card header with no path (phone shows "lib/request.js" only), long lines are cut by the card edge with no horizontal-scroll cue, and README markdown is shown as code.
- Fix: line numbers #6b7686 (about 4.6:1 on #0d1117); show full path with the directory in #8b98a8 and the filename in #e6edf3; add a right-edge 24px fade for overflowing lines; on phone allow `overflow-x:auto` and set code to 12.5px so the highlighted block (not whole file) is fully visible; keep the highlight band but extend it to the card width.
- Principle: WCAG 1.4.3 (informational text), code-reading ergonomics.

### M8. Video dialog (desktop and phone)
- Seen: dialog 767px wide on desktop, with a 90s description, a depth control duplicated from the player (a second place to pick depth), a "Render" button, and a "Close" ghost pill top-right. The video-done state shows a black frame with a spinner in a `<video>` (poster missing) and raw browser controls, "MP4 · 90 s" meta line joined by a dot. The rendering state shows "Rendering 3 s / 90 s, keep this tab visible" in 22px on phone vs 12px on desktop (type does not scale consistently).
- Fix: show a poster frame (first canvas frame) immediately; use a custom 4px progress line plus time and a Cancel text button; use an X icon button (44px) for close; remove the duplicated depth picker by default to the player's current depth with a small "Change" link. State the cost honestly: "Renders in this tab, about 90 s".
- Principle: consistency, recognition over recall, designing-all-states.

---

## LOW

### L1. Header on phone truncates the repo name ("expressjs/ex...") while the hash chip "43fca52" keeps its space (phone). Drop the hash on phone or move it to the Nexus sheet; give the name the space.
### L2. Landing chips (express, fastapi, flask, RepoTour) are 28px high on desktop; on phone 30px (about 60px at DPR2) with 12px gaps: fine, but they should be 44px tall tap targets on phone and say "Try express/express" so they are real repos, not words.
### L3. "Ask about this" collapsed bar uses a bare "?" glyph at 12px and a 94x16 hit area (measured); use a 16px message icon, 44px row, and a one-line prompt ("Ask about this step"); the Send button is a muted dark teal when empty (looks disabled, correct) but the arrow glyph "↑" is a text character.
### L4. "Voice on" pill is a radio-dot glyph "◉" in 11px; use a speaker icon, and indicate state with icon change, not only wording.
### L5. Analysis page: the page title is 32px mono "expressjs/express" which is nice, but "← RepoTour" is 12px mono in #8b98a8 and doubles as the logo; the progress bar is 6px mint with `91 / 177` right-aligned at 12px: fine. The "Analyzing · reading files and routing small calls through Nexus" line uses " · " as a separator (generic pattern).
### L6. Meta text joined with " · " ("Nexus · live routing", "MP4 · 90 s", "Developer · ..."): replace with separate elements or plain words.
### L7. `React Flow` text at 9px / 45% opacity floats over nodes (see H1); remove from the node area.
### L8. Page `<title>` is just "RepoTour" on every route (layout metadata). Set per tour: "expressjs/express tour - RepoTour" and add a social preview image (judges paste links into chat).

---

## What to keep
- The landing preview that plays a real tour of RepoTour itself: it explains the product in 3 seconds without a screenshot. Keep it, make it larger.
- The real, syntax-highlighted code with a highlighted range and line chip; the narration copy is specific and good.
- The honest "RECORDED RUN" label and the open-models-only claim: trust-building, keep and make it legible.
- Reduced-motion support, the focus-visible ring (2px teal, offset 2px), and the token set in `globals.css` (a good base to tighten).

---

## ONE visual direction for the whole app: "Terminal notebook"

Concept: a dark editor that reads like an annotated printed page. Not neon, not glow. Cool graphite surfaces, one warm-white text colour, one acid accent used for exactly one job (the current step), and code treated as the hero. Memorable device: a vertical "gutter rail" (a 1px line with a small numbered marker, like a git graph or a line-number gutter) that runs the full height of every screen and marks position: on landing it marks the three steps (paste, tour, share), in the player it IS the step progress (13 ticks, active one filled), in analysis it is the progress. It ties all screens and replaces the glow.

Type scale (px, 1.25 ratio): 12 / 14 / 16 / 20 / 28 / 40 / 64.
- Display (hero, tour titles): a characterful sans for headings, e.g. "Space Grotesk" or "Instrument Sans" 600, tracking -0.03em; body "Inter" 400 at 16/1.6 (Inter is fine for body, the generic signal is Inter everywhere); code and labels "JetBrains Mono" 13/1.6. Labels are sentence case, mono only for data (paths, tokens, times).
- Never use more than 4 sizes per screen.

Colour roles (keep dark, drop neon):
- bg #0a0c10; panel #11151b; overlay #171c24; hairline #232a35 (border #2e3744 only on overlays).
- text #e8ecf1; secondary #a2adba (about 8:1 on panel); tertiary #6b7686 (4.6:1, large/non-essential only).
- accent (current step, primary button, active node ring): #5eead4 kept but used at most 10% of any screen: one button, one ring, one highlight band. (60/30/10: 60 bg, 30 panels, 10 accent.)
- semantic: error #f87171, warning/recorded #fbbf24, success #4ade80; routing model colours: dominant model #5eead4, exception model #a78bfa (so "which model" is a colour you can see in the map, log and legend).
- Code tokens: keep the existing blue/orange/mint syntax palette.

Spacing scale (4pt base): 4, 8, 12, 16, 24, 32, 48, 64. Page gutters 24 desktop, 16 phone. Panel padding 20 desktop, 16 phone. Gap between panels 16. Hero vertical rhythm 64 / 24 / 32.

Surfaces: three levels only (page, panel, overlay) as above; radii 8 / 12 / 16; borders as inset hairlines; no glows; shadows only on overlays (`0 16px 48px rgba(0,0,0,.6)`). A 24px dot-grid at 4% opacity on the map and the landing background replaces the radial gradient.

Motion: 120 / 240 / 480ms, one easing `cubic-bezier(0.22,1,0.36,1)`; the one hero motion is the map camera moving along the gutter to the next module while the code highlight band slides to the new lines; everything else is a 120ms state change; no looping animations except the landing preview and the streaming Nexus rows (rows enter with 160ms opacity only); reduced-motion = instant.

Screen-by-screen consequences: landing (hero left, live preview right, gutter rail with 3 markers, one proof sentence below), analysis (gutter rail is the progress, Nexus summary sentence first, log second), player (map left, narration + code right, depth control in the narration header, dock reduced to one row), phone (map becomes a strip, code immediately after narration, one-row dock, sheets for Ask / Nexus / video), and error, 404 and loading all use the same centred status layout with the form.

Priority order for the round: H6 (cheap, high-risk screens) and H1/H2/H3 (the player), then H4/H5 (phone), then tokens (M1, M5, M6) applied once so every screen changes together.

Not measured: contrast of dimmed map nodes, placeholder and line numbers (opacity/oklab values my probe could not resolve); suggested replacement colours were computed from the palette values by reasoning, verify with a checker before shipping. Not tested: any state involving a new analysis, Send question, or Render (budget rule).
