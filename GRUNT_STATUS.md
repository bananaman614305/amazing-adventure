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

**Round 123 complete (rain-wet stone floors + clock propagation fix).** New pure
module `src/wetness.js` turns recent rain history into a wetness fraction
(`surfaceWetness`, analytic in the clock, no mutable state), `wetFloorFinish`
(roughness pull toward 0.16 plus a darkening tint) and `wetnessEnabled`
(always true -- material write only, no draw call). `src/world.js` records
base roughness/colour on the plaza and lane floor materials and paints them
via `paintWetFloor`; tint is skipped on white-base (textured) stone so it is
not double-tinted. The lane-floor mesh is now named `lane-floor` so the
browser check can sample it. The frame loop in `src/main.js` now also calls
`environment.paintWeather(clockSeconds)` every frame so the shower and the
damp ground follow the clock during ordinary play rather than freezing per
phase (syncPhase returns early when the phase is unchanged).

Checks at exact HEAD ac5f406: `node --test tests/*.test.mjs` 1730/1730 passed
(wetness 12/12, weather 14/14); `npm run release:manifest` reports 182
required files, all present; desktop browser suite 417/417 checks passed
including the three new wet-floor checks (plaza and lane roughness 0.841 wet
vs 1.0 dry, wetness 0.353 vs 0, finish on both tiers), no console errors.
Mobile suite hung at the npm banner on this host again (same as Round 122);
not yet green. Commits: cb2a45c, f0fdd98, ec62bcb, 5ace311, e69d46b,
46425c6, ac5f406.

## Next steps
1. Re-run the mobile suite (`npm run test:mobile`) for Round 123 on a fresh
   host attempt and record the result; if it hangs again, note the host
   limitation and keep it as a known gap.
2. Refresh `/worker/state/outbox/publish.json` to final HEAD ac5f406 with
   actual checks, evidence, limitations and dependencies.
3. Continue the graphics-realism priority with the next distinct beat (e.g.
   phase-aware surface reflectance or puddle response to the new rain pulse).
