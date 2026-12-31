# Round 261 — the visible rain stops at the lane canopy

## The gap

Round 251 gave the lane a real roof, round 254 taught the HUD and the describe
key the rain is on the roof, round 256 made the floor under it only damp, and
rounds 247–253 muffled the rain bed and added the eave drips. The one surface
still disagreeing with the roof was the visible rain itself: the
`rain-field` instanced streaks (80 drops in a radius-18 disc around the plaza)
had no cover logic at all, so streaks fell straight through the canopy onto
the lane floor the eye could see was sheltered.

The first audit then showed a second gap behind the first: the field's spawn
disc (radius 18 around the plaza) never reached the covered box at all -- the
nearest corner is 19.26 m out and the farthest 28.28 m -- so no streak ever fell
onto the lane, and hiding drops under the roof alone would have left the lane
with no rain to see. The field now spans RAIN_FIELD_RADIUS (ceil(28.28 + 1) =
30, derived from rainCoverBox) with RAIN_FIELD_COUNT = ceil(80 * 30^2 / 18^2) =
223, keeping the plaza's drop density instead of thinning it.

## The change

- **src/rainroof.js** (new, added to REQUIRED_FILES).
  `rainRoofTopAt(x)` reads the top surface from `laneCeilingPlanes()` itself:
  a line from the ridge top at the lane centre to the eave top at each
  overhang edge, so the rule follows the roof geometry rather than a copied
  height. `rainDropVisible(x, y, z)` shows a drop over open ground or above the
  roof top, and hides it inside the covered footprint (`raincover.js`
  `rainCoveredPoint`, the same box the damp floor and the muffled bed read) at
  or below the roof top there. Total: junk coordinates read as visible (open
  sky) and never throw; a covered point with a non-finite height reads as
  hidden.
- **src/world.js** `placeRain`: per drop, when `rainDropVisible` is false the
  instance's scale collapses to zero (x and z zero, length kept out of the
  matrix), so the hidden streak draws nothing; visible drops keep the
  round-123 authored length unchanged. No new geometry, draw call or light,
  so nothing to add to the quality-tier story.
- **tests/rainroof.test.mjs** (new, 7 tests): the roof top is the ridge at the
  centre and the eave at the overhang edge (derived, not authored) and linear
  between; hidden under the roof and visible above it and at open ground at
  any height; the two open lane ends stay visible; junk coordinates visible and
  never throwing; determinism; the radius encloses every box corner and the
  rescaled count puts at least one drop column across the roof.
- **scripts/test-round261.mjs** (browser, 6 checks): audits every live
  `rain-field` instance matrix against the page's own `rainDropVisible` — at
  the day peak on the full tier every shown drop is open ground or above the
  roof and no matrix disagrees with the rule; then steps the field through a
  full fall cycle (80 x 0.1 s) and requires the rule to hold at every step and
  at least one drop to be hidden under the roof at some step (a single frame
  can show none hidden because a drop is only under the roof part of its
  fall); most drops stay shown; screenshot; no page errors.
- **scripts/test-round2.mjs** round-122 block: its `count === 80` assertion
  now compares against the derived `RAIN_FIELD_COUNT` from rainroof.js, the
  same module world.js builds the field from, so the widened field does not
  leave a stale constant in the suite.

## What was checked

- `node --test tests/rainroof.test.mjs` 7/7; neighbours raincover, laneceiling,
  weather, manifest.
- `node scripts/test-round261.mjs` 6/6 PASS: the fall-cycle sweep showed
  maxHidden 2 under the roof with 0 rule violations across 80 steps; screenshot
  `round261-rain-cover.png` 296296 B; no page errors.
- Full unit suite and the browser/mobile release verifications follow.

## Notes on the split

Done directly after the pool refused the round-260 subagents with 503; the
module and its tests are one seam and the browser audit is its mirror, so the
pair did not justify another pool attempt this round.
