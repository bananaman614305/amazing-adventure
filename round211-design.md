# Round 211 design — the dusk light speaks

The cheer quest sends the player to the north wall *at dusk* to watch the
lanterns light the plaza. Pip's whole identity is noticing the lanterns. Yet
every idle block opens on the same live-fact-or-generic line at every phase:
no idle module reads the phase, so a player standing on the wall at dusk (the
exact spot the quest sends them) hears "I run messages, mostly" from a child
whose default line is literally "Have you seen the lanterns at dusk?"

The dusk light is the plaza's one nightly event. An idle block that opens on
it is honest about the world and gives every NPC a phase-aware beat without
changing what the live-fact openings already do.

## The pure module — `src/duskidle.js` + `tests/duskidle.test.mjs`

New pure module, no Three.js, no DOM, no clock, no Math.random. Seeded
`mulberry32` via the caller's rng, in the style of the idle modules.

Two exports:

- `lanternsAlight(phase)` → boolean. True at 'dusk' and 'night', false at
  'dawn'/'day'/null/junk. Total: non-string input is false, never throws.
- `lanternOpening(rng)` → string. One seeded draw over a bank of
  plaza-wide lantern observations, each phrased so any NPC of the plaza cast
  could plausibly say it. Guards a null/throwing/NaN rng to a stable index.

The bank is shared on purpose: the dusk light is one event and the same
observation lands for a child, a guard, a keeper, a trader, a porter, a
cartographer and a clerk. Per-NPC banks would make seven copies of the same
observation; the shared bank keeps the wording in one place.

## Wiring — the seven idle modules + dialogue.js + main.js

Each idle module gains an **optional third `phase` parameter**:
`pipIdle(state, rng, phase)`. Backward compatible — existing callers pass two
args and behave exactly as before.

Opening priority inside each module (after the live-fact and recall
openings, before the generic DEFAULT_LINES):

1. live fact (ribbon / watched / gate / ledger …) — unchanged, still outranks
2. the remembered topic recall — unchanged
3. **new:** `lanternsAlight(phase)` → `lanternOpening(rng)` — a phase-aware
   opening when the dusk light is up
4. generic DEFAULT_LINES — unchanged

The phase opening sits between recall and default so a remembered subject
still wins, and the live facts still outrank the light. No new `liveTopic`:
the light is not a memory topic, so the recall can repeat it honestly.

The modules: pipidle, oswinidle, maraidle, haldenidle, cobidle, sableidle,
wrenidle. Each gets a small unit-test addition: phase 'dusk'/'night' yields a
lantern opening when no live fact and no recall; phase 'day' or no phase
yields the generic default; junk phase degrades to the generic default.

dialogues.js threads `ctx.phase` into each idle call:
`pipIdle(state, idleRng(state, 'pip'), ctx.phase)` and so on for all seven.
main.js:1103 passes `phase: phaseAt(clockSeconds).id` in the ctx object
(`{ clock: clockSeconds, phase: ... }`).

## Browser check — `scripts/test-round211.mjs`

Through the live booted game:

- set the clock to dusk (`api.setClock` at a dusk second), start a Pip
  conversation with no live facts and no memory: the opening is a lantern
  observation, not "I run messages".
- same state at day: the opening is the generic default.
- the live-fact opening (e.g. ribbon held) still outranks the dusk light at
  dusk.
- the recalled topic still outranks the dusk light at dusk.
- no page errors; screenshot saved by byte size only.

## Manifest / dist

Add `src/duskidle.js` and `scripts/test-round211.mjs` to `REQUIRED_FILES` in
`src/manifest.js`, run `npm run release:manifest`, then
`node scripts/build-preview.mjs` (clean tree required). Full unit suite +
desktop + mobile browser suites once per round.

## Economy / honesty

No new sinks, items, coins, flags or dawn resets. The lantern opening is
pure text. The dusk light never claims a lantern was lit by the player's own
walk unless the idle module already reads that flag — this module only reads
the phase, never a flag, so it cannot claim a walked round.