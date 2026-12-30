# Round 257 — the describe key speaks the damp floor under the lane roof

## The gap

Round 256 gave the covered lane floor its own damp finish
(`floorFinishForWetness(coveredFloorWetness(seconds))` in `src/world.js`), and
round 254 taught the describe key that in the covered lane the rain is "on the
roof". But the screen-reader describe key still never said anything about the
ground underfoot: a blind player under the canopy heard the rain on the roof
and nothing about the cobbles it shelters. The one surface that already knew
the floor was damp — the visible finish — had no spoken counterpart.

## Change

- **New pure module `src/groundannounce.js`** (added to `REQUIRED_FILES`,
  manifest regenerated to 257 files):
  - `GROUND_DAMP = 'The cobbles are damp under the roof.'`.
  - `groundDamp(seconds, area)` — true only for the literal area `'lane'`
    (own-property guard on `GROUND_DAMP_AREAS`, the same rule hudweather and
    weatherannounce keep) when `coveredFloorWetness(seconds)` is at or above
    `WETNESS_THRESHOLD` (the puddle threshold, read from `wetness.js`, not
    copied). A non-finite clock or a junk/hostile area is false and never
    throws.
  - `groundSentence(seconds, area)` — `GROUND_DAMP` or `''`; total.
- **`src/announce.js`**: `describeState` pushes `groundSentence(clockSeconds,
  areaId)` right after the weather sentence, guarded the same way. Open ground
  and a dry lane push nothing, so every existing string is byte-identical.
- **`tests/groundannounce.test.mjs`** (new, 10 tests) and a new round-257 test
  in `tests/announce.test.mjs`.
- **`scripts/test-round257.mjs`** (browser, 7 checks) — boots the real game
  and checks the pure rule, the lane dusk/day sentences, the quiet dry lane,
  the plaza without the damp sentence, the sweep agreement with the pure
  module, the spot following the player, a screenshot and no page errors.

## Why the covered wetness, not the open one

The finished covered deck is painted from `coveredFloorWetness(seconds)` =
`surfaceWetness × 0.35` (round 256). The spoken sentence asks the same
covered number against the same threshold, so the damp the player hears and
the damp the stone wears cannot disagree. The same covered wetness is exactly
what a player would see under the canopy: at the dusk peak `coveredFloorWetness`
is 0.233 (damp), while the open plaza would be 0.666 (soaked).

## Tests

- `node --test tests/groundannounce.test.mjs` — 10/10.
- `node --test tests/announce.test.mjs` — 49/49 (including the new round-257
  describe case).
- `node --test tests/weatherannounce.test.mjs tests/hudweather.test.mjs
  tests/raincover.test.mjs tests/manifest.test.mjs` — 38/38.
- `node scripts/test-round257.mjs` — see the run log in the checkpoint.
