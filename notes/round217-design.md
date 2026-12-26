# Round 217 design: the describe key learns the time

## Gap

The describe key (`describeState` in `src/announce.js`) tells a blind
player where they stand, what they carry, their standing with the
factions and the favours they hold, but not the hour or the phase of
the day cycle. A sighted player reads the sky and the clock; a blind
player pressing describe hears `the plaza` and nothing about whether
the market is still open or the lane is lit. The phase-change toast
fills the gap only for a moment and then fades, so it cannot be the
durable source.

A second gap hides inside the first: at dusk and night the lane lanterns
only actually burn once the player walks the lamp round
(`laneLanternsShouldGlow` in `src/areas.js` reads the `laneLanternsLit`
flag). On a fresh save the lane is dark at dusk and night, so the second
gap is conditional: the sentence must name the phase until the lane is
lit, and only then name the burning lanterns.

## Change

New pure module `src/timeannounce.js` exporting
`timeSentence(seconds, options)`, built from
`clockLabel` and `phaseAt` in `src/daynight.js` (both already exist;
no new world logic, only a new spoken sentence over the existing one).
`src/announce.js` (wired by a second subagent, not this one) calls it
and appends the sentence to the describe paragraph.

- Day: `It is HH:MM and the plaza is in Day.`
- Dusk, laneLit false: `It is HH:MM and the plaza is in Dusk.`
- Dusk, laneLit true: `It is HH:MM and the lane lanterns are burning.`
- Night, laneLit false: `It is HH:MM and the plaza is in Night.`
- Night, laneLit true: `It is HH:MM and the lane lanterns are burning.`

The lane-lit sentence replaces the phase sentence rather than sitting
beside it: when the lane is lit, the lanterns are the news, and the
phase word adds nothing the player can act on. Lane-lit at day never
happens (the world's lane rule is false in day); if a caller passes
`laneLit: true` out of sync, the module still says the phase, so the
sentence is never something the world cannot back. The caller that
feeds `laneLit` must pass the world's own answer:
`laneLanternsShouldGlow(state, phaseAt(seconds).id)` in
`src/areas.js`, not a bare phase test.

## Rejected

- **Sable/Wren refusal rule (all-or-nothing refusalNode).** Refusing
  Sable or Wren once strands every later quest-critical exchange with
  that NPC; the design doc flagged this before and the time sentence
  inherits the lesson — a describe line is a *report*, not a *gate*,
  and it must never strand anything. The sentence therefore never
  changes what a player can do, only what they can learn.
- **Ledger clues.** Already wired: `ledgerclues.js` recovers
  `recoverViaDeduction` readings for the fourth-map errand, and the
  describe key already speaks them. The time sentence is the same
  pattern (durable, spoken, backed by world state) applied to the one
  fact still missing.

## Contract

Total on junk: non-finite seconds (NaN, Infinity, undefined, 'x', null)
read as 0, which is Day at 07:00, so every junk clock produces
`It is 07:00 and the plaza is in Day.` Non-boolean laneLit (or a
missing options object) reads as false: only the literal true counts
as lit. Never throws, never emits NaN, undefined or null into the
string. Deterministic: pure function of its inputs, no randomness,
no clock reads. Every sentence ends in one period, no double spaces.

## How it composes with describeState

The existing contract (`tests/announce.test.mjs`, owned by the wiring
subagent): the describe paragraph is one readable paragraph, no double
spaces, ends with a period, and speaks the pack and the standing
verbatim. The time sentence is appended as its own sentence in the same
single-paragraph shape, so the describe key keeps ending in exactly one
period and never doubles a space. `announce.js` is responsible for
joining it in, not this module.

## Tests

`tests/timeannounce.test.mjs` (node:test, node:assert/strict): 14
tests, byte-exact strings at known clocks (day 0/35, dusk 70/87/90,
night 105/142/160), laneLit on/off at dusk and night, laneLit at day,
negative-wrap, junk seconds and non-boolean laneLit, determinism,
no-NaN/undefined, and an agreement test that rebuilds each expected
sentence from `clockLabel`/`phaseAt` so the module can never drift from
the world clock.

## Integration points

- `src/announce.js` — the wiring subagent appends `timeSentence` to
  `describeState`, passing `laneLit` from the world's own
  `laneLanternsShouldGlow(state, phaseAt(clockSeconds).id)` answer in
  `src/areas.js` / `src/daynight.js`.
- `src/daynight.js` — no change; `clockLabel`, `phaseAt`
  are the whole dependency.
- `src/main.js` — the three `describeState` call sites (KeyC,
  touch-Describe, `api.describe`) pass `clockSeconds`, and
  `api.timeSentence(seconds, opts)` exposes the pure sentence so a
  browser check can compare the key against the module.
- `tests/announce.test.mjs` — not modified by this module; the wiring
  subagent owns the describeState contract additions.
