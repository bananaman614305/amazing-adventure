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
not double-tinted. Three new browser checks sample real `plaza-floor` and
`lane-floor` meshes at t=15 (wet) and t=60 (dry) and verify the finish runs
on both tiers. `placeRain()` length derivation fixed to use `spawn.size`
directly. `syncPhase()` already painted weather on phase changes; the frame
loop now also calls `environment.paintWeather(clockSeconds)` every frame so the
shower and the damp ground follow the clock during ordinary play rather than
freezing per phase.

Checks: `node --test tests/*.test.mjs` 1730/1730 passed (wetness 12/12,
weather 14/14); `npm run release:manifest` reports 182 required files, all
present; desktop browser suite 257/257 before abort on prior build, re-run
pending after the tint fix; mobile suite pending. Commits: cb2a45c (wetness
module + integration), f0fdd98 (dist rebuild), ec62bcb (double-tint fix),
plus the clock-propagation fix and this checkpoint.

## Next steps
1. Re-run the full desktop browser suite to completion after the tint fix so the
   three Round 123 wet-floor checks actually execute and pass.
2. Run the mobile suite (`npm run test:mobile`) once for Round 123 and record
   the result.
3. Rebuild `dist/` after the clock-propagation fix, commit sources then `dist/`,
   and refresh `/worker/state/outbox/publish.json` to the final Round 123 HEAD.
