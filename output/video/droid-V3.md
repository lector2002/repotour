# V3: Narration voice with an open local model

Same repo and rules as V1/V2 (read `output/video/droid-V1.md` and `droid-V2.md`; their code is in the working tree). Do not run `npm run build`, do not start or stop servers, do not read `.env.local`, do not change Nexus routing. No comments that describe what code does.

## Goal

The explainer video gets a spoken narration of its captions, made by Kokoro-82M (open model, Apache-2.0) running locally on the server through `kokoro-js` (pin `kokoro-js@1.2.1`). No hosted or closed TTS. Captions stay; the video must still make sense with the sound off.

Measured by the reviewer on this machine (Node 24, Windows): `KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "fp32", device: "cpu" })` loads in about 7 s; `generate(text, { voice: "af_heart" })` takes about 0.35 s per second of speech; a 12-word caption is about 4 s of audio at 24 kHz.

## Server

- `npm i kokoro-js@1.2.1`. Add `serverExternalPackages: ["kokoro-js", "@huggingface/transformers", "onnxruntime-node"]` to `next.config.ts` (read the Next docs in `node_modules/next/dist/docs/` for the option name in this version).
- `src/server/video/voice.ts`: one lazily loaded model per process (keep the promise; a failed load is retried on the next call). `narrationLines(script, depth)` (pure, exported, tested) returns the ordered list of `{ key, text }` that the video speaks: `title` (tagline), `part-<i>` (each part caption), `flow-<i>` (each stop caption), `step-<i>` (each step caption), `summary` ("Start reading here: " + the first file's base name + " first."). Generate each line in order; cache each as WAV (16-bit PCM mono) in `cacheDir(owner, repo, sha)/voice/<depth>/<key>.wav` with a `manifest.json` of `{ key, text, durationMs }`; reuse a cached file when its text is the same.
- `POST /api/video-voice { owner, repo, depth }` (latest tour and the cached video script, as `/api/video-script` does) -> `{ voice: "kokoro-82m", lines: [{ key, durationMs, wav: <base64> }] }`. On any error: status 200 with `{ lines: [], notice: "The voice could not be made, so this video has captions only." }`.

## Timing

- `buildScenes` takes an optional map `key -> durationMs`. Each spoken slot lasts at least the audio plus 500 ms: the title scene, each part's appearance in the big picture (instead of 1.2 s), each flow stop (instead of 2.8 s), each step, the summary. The caption on screen during a slot is the text being spoken.
- If the total with voice would pass 90 s, the parts do not speak: they appear at 1.2 s each and the tagline line is not repeated. If it is still over 90 s, drop the last step. Never over 90 s; stretch holds to reach 60 s as now.
- Export the slot list (key, startMs, durationMs) in the prepared tour.

## Recording

- `recordVideo` gets the decoded audio buffers. Create an `AudioContext` and a `MediaStreamAudioDestinationNode`; add its audio track to the canvas stream; schedule each line's `AudioBufferSourceNode` at the slot start relative to the recording start (`ctx.currentTime` at the moment `recorder.start` runs). Do not connect to the speakers.
- MIME preference with audio: `video/mp4;codecs=avc1,mp4a.40.2`, then `video/webm;codecs=vp9,opus`, then the current list. Without audio keep the current list. Update the mime tests.
- Close the AudioContext when the recording ends or is canceled.

## Dialog

- A "Voice" switch, on by default, in the setup step. Phase `preparing` text: "Writing the video script with Nexus…" then "Recording the voice…" while `/api/video-voice` runs. If the reply has a `notice`, show it in the done state, and the video has captions only.
- `window.__repotourVoice = slots with key, startMs, durationMs, audioMs` as a test hook.

## Tests

- `narrationLines` order and keys; `buildScenes` with durations (slots at least audio + 500 ms; total at most 90 s; parts silent when over; 60 s minimum); the WAV encoder writes a valid 44-byte RIFF header and the right length; the voice route returns the notice when the model throws (mock `kokoro-js`).
- `npm run typecheck` and `npm test` pass.

## Two small fixes from the V2 frame sheet

- Flow scene: the subject pill sits on the card's icon when the dot arrives. When the dot is on a card, put the pill above the card's top edge (outside the card), never on the icon or the label.
- Summary: `why` is cut by word count mid-phrase ("The tiny Hello World example shows the whole"). Ask the model for a complete phrase of at most 8 words; in repair, cut by width at 40 px into one line ending in "…" only when it does not fit, never by word count.
