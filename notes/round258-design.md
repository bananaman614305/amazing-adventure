# Round 258 — the describe key speaks the canopy's eave drips

## The gap

Round 251 gave the market lane a roof, round 252 hung a bead field off its
eave lines (src/lanecanopydrops.js), round 253 gave the ticks a sound
(src/eavedripsound.js), and round 254 taught the describe key that in the lane
the rain is "on the roof". Round 257 taught it the damp cobbles underfoot.
The drip field itself — the roof's one honest output in a shower — was still
never spoken: a screen-reader player standing under the canopy heard the roof
and the floor but not the eaves running.

## The change

- **src/eaveannounce.js** (new, added to REQUIRED_FILES).
  `EAVE_DRIP = 'Water drips from the eaves of the roof.'`,
  `EAVE_DRIP_AREAS = { lane: true }` (frozen, own-property guard).
  `eaveDrips(seconds, area)` is true only for the literal area `'lane'` with a
  finite clock whose `dropsIntensity(seconds) >= DROPS_MIN_INTENSITY` — the
  exact test `dropsEnabled()` (lanecanopydrops.js) uses before it draws a
  single bead, and the same intensity `eaveDripGain` reads for sound. So the
  sentence, the bead field and the tick sound can never disagree: the residue
  after a shower (t≈90 at 0.0208 < 0.05) is silent in all three.
  `eaveSentence(seconds, area)` returns the sentence or `''`. Junk clock, boxed
  String, prototype key or a hostile object whose `toString` throws read as
  silent and never throw.
- **src/announce.js**: `describeState` pushes `eaveSentence(clockSeconds,
  areaId)` right after the damp-floor sentence, guarded the same way. Order in
  the lane at the dusk peak: roof, damp floor, eave drips. Open ground, a dry
  clock and the residue clock push nothing, so all earlier describe strings are
  byte-identical.
- **tests/eaveannounce.test.mjs** (new, 10 tests): pinned wording, dry clocks
  [0, 50, 60], the three peaks (75, 15, 135), residue clocks (30, 90, 150)
  silent, open ground silent, a 0..180 step-0.5 sweep equal to
  `dropsEnabled(dropsIntensity(t), 'full')`, wrap, junk clocks, junk/hostile
  areas, determinism.
- **tests/announce.test.mjs**: new test `describeState speaks the canopy eave
  drips in the lane` (lane dusk/night present; damp sentence before the eave
  sentence; dry and residue clocks silent; plaza/outside silent; no NaN).
- **scripts/test-round258.mjs** (browser, 8 checks): boots the real game; pure
  rule; lane dusk ordering with no double space; lane night peak present and
  dry/residue quiet; plaza silent; sweep agreement with `eaveSentence`; the
  sentence follows the player's spot (lane → plaza → lane); screenshot
  `round258-eave-describe.png` saved by size; no page errors.
- **src/manifest.js** + `release-manifest.json`: 258 required files.

## Why the drip threshold (not the rain threshold)

The rain sentence ("It is raining steadily on the roof.") already speaks for
the whole shower (`weatherSentence`, `WEATHER_RAIN_THRESHOLD`). The eave
sentence is about the *drip field* the player can see and hear, whose rule is
`dropsIntensity >= DROPS_MIN_INTENSITY` (0.05). During the first moments of a
shower and in the residue after it, the rain may be under the rain threshold
while beads still tick — the eave sentence follows the beads, not the sky.
