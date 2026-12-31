# Round 260 — the describe key speaks the standing water on the plaza

## The gap

Round 259 taught the describe key the plaza's soaked paving, but the puddle
field (`src/puddles.js`, mesh `meadow-puddles`) is a separate thing the eye
sees: once the rain passes its threshold, glossy pools stand in the hollows
across the paving, and the key never named the water a blind player would step
through. All 18 default puddles land inside the plaza rectangle (none in the
lane, none outside), so a plaza-only sentence is truthful everywhere it is
spoken.

## The change

- **src/puddleannounce.js** (new, added to REQUIRED_FILES).
  `PUDDLE_STANDING = 'Rainwater stands in the hollows of the paving.'`,
  `PUDDLE_STANDING_AREAS = { plaza: true }` (frozen, own-property guard).
  `puddleStanding(seconds, area)` is true only for the literal area `'plaza'`
  with a finite clock whose `surfaceWetness(seconds) >= WETNESS_THRESHOLD` —
  the same wetness and threshold `puddleRainActive` and the plaza floor finish
  read, so the spoken water and the visible pools cannot disagree if the
  threshold or lookback moves. `puddleSentence` returns the sentence or `''`.
  Junk clock, boxed String, prototype key or a hostile object whose `toString`
  throws read as silent and never throw.
- **Tier decision.** The visible field also drops on the low tier
  (`puddlesEnabled`), because a translucent fill-rate hungry sheet is what the
  low tier loses; that is a rendering budget, not a fact about the world. The
  spoken rule ignores the tier, matching the announce family precedent
  (weather, ground, eaves, paving all speak the world, not the tier), so a
  low-tier player is still told the puddles are there.
- **src/announce.js**: `describeState` pushes `puddleSentence(clockSeconds,
  areaId)` right after the soaked-paving sentence, guarded the same way. On
  the plaza at the dusk peak the key reads: rain, soaked paving, then the
  water in the hollows. The lane keeps its covered damp sentence and never
  hears this one; dry clocks (t=0, 45, 60, 120) and the residue clock (t=105)
  push nothing, so all earlier describe strings stay byte-identical.
- **tests/puddleannounce.test.mjs** (new, 9 tests): pinned wording, dry clocks,
  the three peaks (75, 15, 135), lane/outside silent, a 0..180 step-0.5 sweep
  equal to `surfaceWetness(t) >= WETNESS_THRESHOLD`, wrap, junk clocks,
  junk/hostile areas (including `toString` and `__proto__`), determinism.
- **tests/announce.test.mjs**: new test `describeState speaks the standing
  rainwater on the plaza` (plaza dusk/night present; soaked paving before
  standing water; no double space; dry and residue clocks silent; lane and
  outside silent; no NaN).
- **scripts/test-round260.mjs** (browser, 9 checks): boots the real game; pure
  rule; plaza dusk ordering with no double space; plaza night peak present and
  dry/residue quiet; lane never hears it while keeping its damp sentence; sweep
  agreement with `puddleSentence`; the sentence follows the player spot; the
  spoken water agrees with the visible `meadow-puddles` mesh on the full tier
  (visible and spoken at 75, hidden and silent at 0); screenshot; no page
  errors.

## What was checked

- `node --test tests/puddleannounce.test.mjs` 9/9,
  `tests/pavingannounce.test.mjs` 9/9, `tests/announce.test.mjs` 42/42.
- Neighbouring announce/wetness/puddles suites, preview + manifest.
- `node scripts/test-round260.mjs` 9/9 PASS (screenshot
  `round260-puddle-describe.png` 322991 B, no page errors).

## Notes on the split

The round was planned as two subagents (module + tests, browser script + note);
all three attempts were refused by the free pool with HTTP 503 ("a request for
this task is already running"), so the round was done directly.
