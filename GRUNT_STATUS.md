## Current task

**Round 134 (continuous star-field blend across phase boundaries): sources and
dist committed; desktop suite 462/462 pass; mobile suite not yet run.**
`src/stars.js` now exports `starFieldOpacityAt(seconds, window)` which blends
the field's opacity across the day/dusk (70), dusk/night (105) and night/day
(180, wrap) boundaries with a 12-second smoothstep window instead of stepping.
`src/world.js` gained `paintStars(seconds)` (full tier blends, low tier keeps
the phase anchor) plus a `starClock` for re-derivation, and `setQuality`
re-paints the field on a tier flip. `src/main.js` calls `paintStars` in both
`syncPhase` and the frame loop. Unit tests: 15 pass in stars (1895 total, 0
fail). Focused real-browser probe verified opacity 0 at day, 1 at deep night,
0.5 at the wrap midpoint (179.9/0.1 within 0.025), low-tier re-derive keeps
the phase anchor, and flipping back to full restores the blended value.

Committed: `2eb0cd3` (sources), `10426ce` (dist rebuild).

## Next steps
1. Run the mobile suite once for Round 134 and record its result.
2. Publish Round 134 (with 133 and 132) via the PR-only fallback once mobile is green.
3. Round 134 remaining candidates: continuous blending of moon/clouds/fireflies
   at phase boundaries (moon disc opacity, cloud opacity, firefly field).
4. Publish Round 134 (with 133 and 132) via the PR-only fallback once desktop
   is green.
