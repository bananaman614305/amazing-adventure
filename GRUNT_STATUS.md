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

**Round 131 (horizon ridge rides the atmosphere curve): complete and verified; pending publication.**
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
Final verification on committed HEAD `2946e34`: unit suite 1865/1865;
desktop browser suite 445/445 checks passed, `PASS no console errors`, exit 0.
All seven new Round 131 ridge checks passed with exact curve agreement and zero
boundary deltas, and the older sky-dressing ridge check passed too.
The mobile suite was attempted once but aborted on a CDP detached-frame error
at `scripts/test-mobile.mjs:684/736` before printing any checks: an
environment/browser flake on this GPU-less host, not a pass and not a game
failure. No checks were weakened.
Trusted release channel still blocked by host infrastructure; PR-only fallback
in use. Round 130 published as PR #59.

## Next steps
1. Publish Round 131 via the PR-only fallback at the final committed HEAD
   `2946e34874e57511eefec2fa2ea1609b8558611f`, with a body recording unit
   1865/1865, desktop 445/445 and the honest mobile abort; end the turn and
   read `publish-result.json` next cycle.
2. Round 132 candidate: continuous sun/key-light direction along the atmosphere
   curve (disc, key light, contact shadows, cloud passers), with a quantised
   cache and a low-tier phase constant. Preserve `atmosphereAt`'s fog contract.
3. Other realism candidates: night shadow direction vs visible moon, perimeter
   wall shadows, continuous blending of stars/moon/clouds/fireflies at phase
   boundaries.