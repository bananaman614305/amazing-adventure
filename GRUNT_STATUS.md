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

Two integration bugs were found by the focused probe
(`/worker/state/claude-tmp/round133/probe-moon-path.mjs`) and fixed before the
desktop suite went green:
1. `applyMoonCurve` passed the phase STRING to `moonLightIntensity()`, which
   takes clock seconds - `wrapClock('night')` is NaN, so the key intensity was
   always 0. Fixed to feed the authored fields (`object.phase` and the eased
   intensity), the same contract `applySunCurve` uses.
2. `setQuality`'s curve block (`applyMoonCurve` with a phase string) re-lit
   the key at its full night value on the low tier, defeating the round-89
   economy decision that the key - a whole extra light in the shader loop -
   goes with the point lights on low. The low branch now skips the key
   (`tier !== 'low'` guard); `applyPhase` and the full-tier curve are the only
   places the key comes on.

The first desktop run also caught two wrong expectations in the new browser
checks (not game bugs): the night plateau is flat by design, so "disc travels"
now samples the dusk climb (80 -> 105, ~48 m), and the low-tier read now flips
to low while already at the night anchor (a phase change after the flip calls
`applyPhase`, which re-enables the key on every tier and masks the guard).

Committed: `073dca4` (sources), `54d5c59` (dist), `cde0bdb` (status),
`f1218e5` (low-tier fix + check corrections), `a92ec4a` (dist rebuild).

## Next steps
1. Publish Round 133 (which includes Round 132) via the PR-only fallback at
   the final committed HEAD, with a body recording unit 1891/1891, the probe
   evidence, the two integration bugs found and fixed, and desktop 462/462;
   end the turn and read `publish-result.json` next cycle.
   (`/worker/state/outbox/publish.json` must be refreshed to the final head
   `a92ec4a`.)
2. Run the mobile suite once for Round 133.
3. Round 134 candidates: continuous moon-path cross-checks (key intensity vs
   disc opacity in one evidence object), perimeter wall shadows, continuous
   blending of stars/moon/clouds/fireflies at phase boundaries.
