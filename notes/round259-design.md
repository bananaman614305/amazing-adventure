# Round 259 — the describe key speaks the soaked paving on the plaza

## The gap

Round 257 taught the describe key the cobbles under the lane roof are damp and
round 258 taught it the canopy's eave drips — but the open ground the rain
actually falls on had no spoken line. A blind player on the plaza in the dusk
shower hears "It is raining steadily." and the wet-step sound, but the key
never says the paving is soaked, even though the plaza floor's finish has read
`surfaceWetness(seconds)` since round 122 and the puddle field reads the same
number.

## The change

- **src/pavingannounce.js** (new, added to REQUIRED_FILES).
  `PAVING_SOAKED = 'The paving is soaked with rain.'`,
  `PAVING_SOAKED_AREAS = { plaza: true }` (frozen, own-property guard).
  `pavingSoaked(seconds, area)` is true only for the literal area `'plaza'`
  with a finite clock whose `surfaceWetness(seconds) >= WETNESS_THRESHOLD` —
  the same wetness and threshold the plaza floor finish, the puddles and the
  lamp streaks read. So the spoken soaking and the visible gloss cannot
  disagree if the threshold or lookback moves. `pavingSentence` returns the
  sentence or `''`. Junk clock, boxed String, prototype key or a hostile
  object whose `toString` throws read as silent and never throw.
- **src/announce.js**: `describeState` pushes `pavingSentence(clockSeconds,
  areaId)` right after the eave-drip sentence, guarded the same way. On the
  plaza at the dusk peak the key reads: rain, then soaked paving. The lane
  keeps its covered damp sentence (`GROUND_DAMP`) and never hears this one;
  dry clocks (t=0, 45, 60, 120) and residue clocks (t=105, 1 s lookback below
  the threshold) push nothing, so all earlier describe strings are
  byte-identical.
- **tests/pavingannounce.test.mjs** (new, 9 tests): pinned wording, dry
  clocks, the three peaks (75, 15, 135), lane/outside silent, a 0..180 step-0.5
  sweep equal to `surfaceWetness(t) >= WETNESS_THRESHOLD`, wrap, junk clocks,
  junk/hostile areas, determinism.
- **tests/announce.test.mjs**: new test `describeState speaks the soaked
  paving on the plaza` (plaza dusk/night present; weather sentence before the
  soaked one; dry and residue clocks silent; lane and outside silent; no NaN).
- **scripts/test-round259.mjs** (browser, 9 checks): boots the real game; pure
  rule; plaza dusk ordering with no double space; plaza night peak present and
  dry/residue quiet; lane damp without a soaked line; sweep agreement with
  `pavingSentence`; the sentence follows the player's spot (plaza → lane →
  plaza); screenshot `round259-paving-describe.png` saved by size; no page
  errors.
- **src/manifest.js** + `release-manifest.json`: 259 required files.

## Why the plaza only

The lane is covered by `GROUND_DAMP` ('The cobbles are damp under the roof.'),
which speaks from the covered wetness — a soaked sentence there would both
duplicate and contradict it. Outside ground is not a paved area the game
dresses, so it says nothing: the rule stays with what the finish actually
paints.
