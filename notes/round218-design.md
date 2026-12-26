# Round 218 — the dusk idle and the ending stop assuming a lit lane

Round 217 fixed the one place that read the lane's lanterns by phase alone
(`timeannounce.describeState`): dusk and night are not the same thing as the
lane lamps being on, because the lane is lit only after the player walks the
lamp round at the lane post (`laneLanternsLit`), and `laneLanternsShouldGlow`
in `src/areas.js` is the single rule that knows it. Two more places still made
the phase-alone assumption, and both spoke to the player.

## Finding 1 — the dusk opening in all seven idle blocks (`src/duskidle.js`)

Every idle block opens on a lantern beat once `lanternsAlight(phase)` is true
(dusk or night), through `lanternOpening(rng)`. The bank of lines it dealt was
fixed and all three lines asserted the plaza's four lamps *and* the lane: "I
count them every dusk, and all four answered tonight", "Gold for about a
minute…". On a fresh save at dusk the lane is dark, so the beat described a
lane that had not been lit. The plaza lamps themselves do light by phase
(`daynight.lanternsLit`), so the four plaza lamps were truthful; it was the
lane claim — and the "they were waiting for the dusk" framing, which presumes
the lane reached dusk lit — that lied.

`lanternOpening(state, phase, rng)` now takes the save and splits the bank:

- **lane lit** (`laneLanternsShouldGlow(state, phase)`): the three lines that
  count all four plaza lamps going gold and, at most, leave the lane out.
- **lane dark** (fresh save, or any state without a `flags` table): two lines
  that name the plaza lamps as up and the lane as dark on purpose.

`lanternsAlight(phase)` stays a pure phase predicate — it gates whether the
dusk beat exists at all, and the plaza lamps do light by phase.

All seven call sites pass `state`: `haldenIdle`, `cobIdle`, `oswinIdle`,
`pipIdle`, `sableIdle`, `wrenIdle`, `maraIdle`. (Oswin's own lane-lit branch
still outranks the dusk beat, as before.)

## Finding 2 — the epilogue's lantern and exit clauses (`src/endingtime.js`)

`lanternClause` and `exitLightClause` were written in round 194 from the
phase alone: "The lanterns are lit" at dusk/night, and the walk out "under the
lanterns". On a dark lane that is false — the only light out there is the
plaza's four lamps. Both clauses now ask the same rule:

| phase | lane dark | lane lit |
|---|---|---|
| day | "The lanterns are out until dusk" / "while the light is still good" | same |
| dusk | "The lane is dark" / "while the light is still good" | "The lanterns are lit" / "while the light is still good" |
| night | "The lane is dark" / "in the dark" | "The lanterns are lit" / "under the lanterns" |

`buildEpilogue(state, phase)` threads the save into both clauses; `main.js`
already passed the phase at both places (HUD refresh and the ending-open
click), and the existing `ember`/`lane` data in `endingtime.js` are untouched.

## Tests

- `tests/duskidle.test.mjs` — 9 tests: the phase gate; the bank split on a
  fresh vs lit state; day/dawn always dark-line whichever way the flag reads;
  determinism; hostile rng, hostile state, hostile phase; and a drain of both
  banks over 4096 seeds proving the dark bank never claims a lit lane and the
  lit bank never claims a dark one.
- `tests/endingtime.test.mjs` — 14 tests pinning the table above, the junk
  phase/state/throwing-getter fallbacks and case-insensitive phase ids.
- `tests/epilogue.test.mjs` — 22 tests: the ending's opening and closing carry
  the clause for the hour and the state it is read with.
- `scripts/test-round218.mjs` — real booted page: `lanternOpening` banks on
  the live page, Pip's real dialogue opening at dusk dark vs lit, the DOM
  ending at day / dusk / night dark / night lit, screenshot by byte size.
- `scripts/test-round194.mjs` and `scripts/test-round211.mjs` updated for the
  new signatures.

## Rejected

- Driving the bank from `flags.laneEverLit`: it persists past dawn and would
  make a dark lane claim its lanterns are lit again the next dusk.
- Widening `lanternsAlight(phase)` to take state: the plaza lamps are the
  phase's, and several callers use it only as "is it dusk or night".
