# V6: One prompt rule from the second review

Same rules as before. Only edit the video script prompt in `src/server/video/script.ts` and its test; bump the script version to 5 so caches regenerate. Do not run `npm run build`, do not start or stop servers.

The reviewer (a non-developer view of the Express video) found the "Checks for changes" part and its step (ETag / cache freshness) confusing: viewers read "changed" as "edited", and it breaks the story of ask, read, build, send. Add to the prompt: parts, flow stops and steps must be things a newcomer can picture in the story; skip caching, ETags, freshness checks, performance tweaks, internal bookkeeping and error plumbing unless they are what the project is for. Add a test that the prompt contains this rule. `npm run typecheck` and `npm test` pass.
