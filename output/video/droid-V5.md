# V5: Three layout fixes from the V4 frame sheet

Same rules as V1 to V4. Do not run `npm run build`, do not start or stop servers, do not read `.env.local`, do not change Nexus routing. No comments that describe what code does. Script version 4 (ignore older caches).

1. Story roles. Express got actor "Developers" with input "asks for a web page": developers do not ask for pages, visitors do. Prompt: `actor` is the person who meets the result day to day (for a web framework "A visitor"; for a search tool "You"; for a library, the person using the app built with it), and `input`/`output` describe that person's action and result. The `caption` still says who builds with the project. Fallback unchanged.
2. Story scene is too small (about a quarter of the frame is used). Lay it out across the frame between y 160 and y 820: actor icon 200 px centred at x 380 with the label at 56 px below it; the project box 560x320 centred at x 1480 with its icon 120 px and the repo name at 56 px; the two arrows span from x 560 to x 1180, 6 px, with `input` (52 px) above the top arrow and `output` (52 px) below the bottom arrow, 140 px apart.
3. Part labels are cut by word count ("Reads what was" from "Reads what was asked"). Prompt: label at most 3 words and a complete phrase. Repair: if a label has more than 3 words keep it whole up to 4 words, and over 4 words fall back to the module name; never cut mid-phrase. Test it.
4. Cards on one row are 520 px tall with empty space. Cap the card height at 400 px and centre the grid vertically between y 120 and y 880; cards stay as wide as now.

Tests for 1 (prompt contains the actor rule), 3 and 4 (card height at most 400 for 1 to 5 parts, grid centred). `npm run typecheck` and `npm test` pass.
