# V8: Simple 3D explainer, part 2: server render job

Same repo and rules as V7 (read `output/video/droid-V7.md`; its 3D stage is in the working tree at `/video-stage/[owner]/[repo]` with `window.__stage`). Do not run `npm run build`, do not start or stop servers, do not read `.env.local`, do not change Nexus routing. No comments that describe what code does.

## Goal

"Make video" renders the 3D explainer on the server, frame by frame in a headless browser, and encodes it with ffmpeg, so the output is deterministic. It replaces the real-time MediaRecorder path.

Measured by the reviewer on this machine: headless Chromium with `--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist` uses the RTX GPU and draws and captures a shadowed 1080p Three.js frame as JPEG in about 32 ms; without those flags it falls back to SwiftShader at about 144 ms per frame.

## Server

- Move `playwright` from devDependencies to dependencies. Add it to `serverExternalPackages` with the existing entries.
- `src/server/video/render3d.ts`:
  - `renderVideo({ owner, repo, depth, voice, origin, onProgress, signal })`: make sure the script exists (reuse the logic of `/api/video-script`: cached or generated, fallback on Nexus errors with a notice) and, when `voice`, the voice lines (reuse `voice.ts`; on failure continue without voice and keep its notice). Launch Chromium with the GPU flags (if the launch or the stage fails, retry once without them). Open `${origin}/video-stage/${owner}/${repo}?depth=${depth}&voice=${voice ? 1 : 0}`, wait for `window.__stage.ready` (timeout 120 s), read `totalMs` and `slots`.
  - Frames: 30 fps, `t = i * 1000 / 30` for `i` from 0 while `t < totalMs`; for each, `await page.evaluate(t => window.__stage.frame(t))`, decode the base64 JPEG and write it to ffmpeg stdin (`-f image2pipe -framerate 30 -c:v mjpeg -i -`). Respect stdin back-pressure (await `drain`).
  - Audio: build one narration WAV in code (pure function `mixNarration(slots, lines, sampleRate)` -> 16-bit mono PCM, each line placed at its slot `startMs`; tested), write it to a temp file, and pass it as the second ffmpeg input. No voice: no audio stream.
  - Encode: `-c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p -movflags +faststart`, audio `-c:a aac -b:a 128k -shortest`. ffmpeg path from `process.env.FFMPEG_PATH` or `ffmpeg`.
  - Output: `cacheDir(owner, repo, sha)/video/<depth>-<voice|novoice>-v<script version>.mp4`. A cached file is returned at once.
  - Progress phases: `script`, `voice`, `stage`, `frames` (with done/total), `encode`, `done`, `error`. Cancel with the signal: close the browser, kill ffmpeg, delete the partial file.
- Jobs: `src/server/video/jobs3d.ts`, an in-memory map keyed by `owner/repo/depth/voice`; a second request for the same key joins the running job; one render at a time (a simple queue). Keep finished jobs for 30 min.
- Routes:
  - `POST /api/video-render { owner, repo, depth, voice }` -> `{ jobId }`. `origin`: `process.env.RENDER_ORIGIN`, else `http://127.0.0.1:${process.env.PORT ?? 4000}`.
  - `GET /api/video-render?id=` -> `{ phase, done, total, notice?, url? }`.
  - `DELETE /api/video-render?id=` cancels.
  - `GET /api/video-file?owner=&repo=&depth=&voice=` streams the cached mp4 (`video/mp4`, `Content-Length`, range requests not needed, `Content-Disposition` only with `download=1`). Validate `owner` and `repo` with the same rules as the other routes and never build a path from unchecked input.

## Dialog (`src/features/video/VideoDialog.tsx`)

- Render posts the job and polls every 500 ms. Keep `data-video-phase` (`preparing` for script/voice/stage, `recording` for frames and encode, `done`, `error`), Cancel (DELETE), Escape, the depth choice (Beginner first), the Voice switch. Progress text in plain words: "Writing the script with Nexus…", "Recording the voice…", "Building the 3D scene…", "Drawing frame 812 of 2550", "Encoding…".
- Done: a `<video controls>` of `/api/video-file?...` and the download link with `data-video-download` pointing to the same URL with `download=1`. Show the notice line if any.
- `window.__repotourVideo` keeps its shape (status, progress, mime `video/mp4`, durationMs) so `scripts/e2e.mjs` and `scripts/video-record.mjs` keep working; the e2e download reads the link `href`, so it must be a same-origin URL it can fetch.
- Delete the 2D renderer code that nothing uses any more (`canvasScenes.ts`, `renderFrame.ts`, `recordVideo.ts`, `prepare.ts` and their tests where they only test removed code), but keep the pure modules the 3D stage uses (`layout.ts`, `icons.ts`, `fonts.ts`) and their tests.

## Tests

- `mixNarration` (offsets, length = total, clipping), job map (join same key, queue order, cancel), the file route rejects bad owner/repo, the progress-to-phase mapping, ffmpeg argument builder (with and without audio).
- `npm run typecheck` and `npm test` pass.

## Also fix in the stage (from the 15 s sample)

- About 3 s into the main flow the camera jumps to a near top-down view above the first objects and the labels stack ("Directs the request", "Starts the app", "the visitor's request" in one column). The follow camera must keep elevation 30 to 40 degrees and a minimum distance of 9 units from the packet for the whole flow scene, including its first 4 s and while the packet turns on the S-curve (use the path tangent smoothed over about 1.5 s, not the instant tangent). Add a test that samples the flow scene every 100 ms and checks elevation, distance, and that the camera moves less than 1.2 units between samples.
