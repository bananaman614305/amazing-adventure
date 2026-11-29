## Current task

**Round 133 (the moon disc and the moonlight key share one continuous path):
complete and verified; pending publication.**
A probe measured the moon disc and the key light a constant 12.49 degrees apart
at every clock inside the night window, and neither one travelled: the disc sat
at a fixed authored dome point while the key held its own fixed direction.
`src/moonpath.js` now holds one frozen key table around the cycle and one total
sampler (`moonAt`) returning the point, direction and eased elevation for both
consumers. The night plateau elevation is derived from the authored
`MOON_POSITION` so the full moon never moves from where players know it; the
dusk climb and dawn fade ease the moon up and down instead of snapping at the
105 boundary. `applyMoonCurve` in `src/world.js` writes the disc position and
opacity, re-aims the key at the negated direction pushed out to
`MOON_KEY_DISTANCE`, and scales the key intensity by the eased climb (base from
`MOONLIGHT_INTENSITY`). The low tier re-derives the phase anchors so a tier
flip never leaves a half-lit moon standing.

Integration bug found by the focused probe and fixed: `applyMoonCurve` passed
the phase STRING to `moonLightIntensity()`, which takes clock seconds -
`wrapClock('night')` is NaN, so the key intensity was always 0. The applier now
feeds the authored fields (`object.phase` and the eased intensity) directly,
the same contract `applySunCurve` uses. The focused probe
(`/worker/state/claude-tmp/round133/probe-moon-path.mjs`) then measured
alignment 1.0 at every sampled clock, key intensity 0.32 at night, key off by
day, and the dusk hint scaled by the climb. Unit suite 1891/1891; desktop
browser suite not yet run this round.

Committed: `073dca4` (sources) and `54d5c59` (dist rebuild). The tree is clean.

## Next steps
1. Publish Round 133 (which includes Round 132) via the PR-only fallback at
   the final committed HEAD `54d5c59`, with a body recording unit 1891/1891,
   the probe evidence, and the desktop suite result once run; end the turn and
   read `publish-result.json` next cycle. (`/worker/state/outbox/publish.json`
   still points at the round-132 head `9041e7a` and must be refreshed.)
2. Run the full desktop browser suite once for Round 133 to confirm the seven
   new checks (462/462 expected), then the mobile suite.
3. Round 134 candidates: continuous moon-path cross-checks (key intensity vs
   disc opacity in one evidence object), perimeter wall shadows, continuous
   blending of stars/moon/clouds/fireflies at phase boundaries.
