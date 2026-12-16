# V7c: 3D stage, second fix list

Same rules as V7/V7b (this session). Do not run `npm run build`, do not start or stop servers. No comments that describe what code does. From the new frame sheet:

1. Big picture: labels of objects that have not risen yet float in empty space. A label shows only when its object's rise is over 60 %, and fades in with it.
2. Main flow: the camera swings to near top-down angles and the labels stack up ("Starts the app", "Directs the request", "Reads the request", "Sends the page" in one column). Use one steady follow camera: elevation 30 to 40 degrees, always looking along the path direction from behind and to the side of the packet, distance so the current and next objects are both in frame; smooth (eased) changes only. Show labels only for the object the packet is at or heading to, plus the packet's own label; hide the others.
3. Summary: world labels draw over the panel, and the heading is cut ("Start h…"). Overlay panels mask labels: never draw a world label whose box intersects an overlay panel. The summary panel spans x 860 to 1840; the heading fits on one line at 64 px (shrink to 52 px if needed, never "…").
4. Steps: a large empty band between the step title and the code inside the panel. Size the panel to its content (header + title + code + callout, 32 px padding) and centre it vertically above the caption band.
5. Labels never draw over the wordmark (top-left 300x60) or the caption band.

Tests for 1 (label visibility from rise progress), 3 (labels masked by a panel box) and the follow camera (elevation between 30 and 40 degrees for every t in the flow scene). `npm run typecheck` and `npm test` pass.
