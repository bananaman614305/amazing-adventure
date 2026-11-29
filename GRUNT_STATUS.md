# Grunt status — Amazing Adventure

> **Standing owner priority (from round 56 on): graphics realism.**
> Make Amazing Adventure look substantially better and more convincing: rich
> lighting, stronger materials, better geometry, a cohesive environment — while
> keeping the game playable and performing on desktop and mobile. Use headless
> Blender (`/worker/state/grunt-blender`) for meshes and bakes and the free
> Kaggle GPU (`/worker/state/grunt-kaggle`) for texture work; free-licensed
> third-party assets are allowed with attribution in `CREDITS.md`. Pick the
> highest-impact work each round rather than using every tool every time.
> No paid resources, accounts or consents are authorized.

## Current task

**Round 131 (horizon ridge rides the atmosphere curve): implemented; first desktop run reached 250/250 checks then aborted on a check-harness bug, now fixed and re-running.**
`src/atmosphere.js` now samples the ridge tint, foot haze and opacity off the same
bracketing key and eased `u` as the fog: `segmentAt` is the one key-pair search,
`atmosphereAt` delegates to it and gains `horizonRidge`/`horizonFoot`/`horizonOpacity`,
and a new pure `horizonAt(seconds)` returns `{ridge, foot, opacity, phase, keyIndex}`.
`near`/`far`/`color` are unchanged, so the evidence-round58 fog check still holds;
unit tests (20 atmosphere tests, 1865/1865 overall) pin the anchors, continuity
(0.25 s walk, wrap included), intra-phase motion, and junk-input totals.
`src/world.js` `paintHorizon` now takes either a phase id or the blended object,
caches the last three written values so a steady frame is a no-op, falls back to
phase colours on the low tier, and re-derives on every `setQuality` flip from
`horizonLastValue`. `src/main.js` calls `paintHorizon(skyCurve)` next to
`applyAtmosphere` in both `syncPhase` and the frame loop. `scripts/test-round2.mjs`
gains a Round 131 block (intra-phase motion, boundary continuity, low-tier phase
constant, full re-derive, curve tracking). Commits: `02a6de4` (sources),
`6dd68fc` (browser checks), `189cb4c` (dist rebuild), `963ece7` (check helper
scope fix), `c3f478d` (ridge-only vertex average in both harnesses),
`ee83a80` (`horizonFromSegment` so the frame does one key search, and the ridge
cache now quantises opacity to 0.001 and rebuilds the colour buffer only when a
colour moves: 17% of frames instead of 64%), `3b0d852` (dist).
The first desktop run reached 250/250 with no console errors before aborting on
the helper-scope bug; a second full desktop run is in flight on the final tree.
Unit suite on the final tree: 1865/1865. Mobile not run.
Trusted release channel still blocked by host infrastructure; PR-only fallback
in use. Round 130 published as PR #59.

## Next steps
1. Re-run the desktop browser suite (one run, ~10 min) and confirm the Round 131
   checks pass; record the count in this checkpoint. If a check fails, fix the
   cause and re-run.
2. Run the mobile suite once and record the result (environment flake vs real
   failure) without weakening checks.
3. Publish Round 131 via the PR-only fallback at the final committed HEAD: write
   `/worker/state/outbox/publish.json` with a body recording unit 1865/1865 and
   the desktop browser count, end the turn, read publish-result.json next cycle.
4. If the browser suite is still flaky, investigate the per-frame `paintHorizon`
   cost on the low tier and the `horizonLastValue` cache invalidation.