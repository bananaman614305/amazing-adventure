# Round 224 design — the north terrace is nameable and describable

## The gap

Sable's map errand sends the player to the north terrace, and the terrace is a
real walkable slab (TERRACE in src/terrain.js, reached up the ramp at its south
lip). Two things were not reachable for a blind or keyboard-only player:

- The compass (`compassTargets()` in src/main.js) had no entry for the terrace,
  so the spoken compass never listed it and `startGuidedTravel('terrace')`
  could not walk the player there.
- `areaAt` returns `plaza` on the terrace, because the plaza's rectangle
  (minZ -17.5) covers the slab. Pressing C up on the gallery spoke the
  courtyard description and nothing said the player was elevated.

## The chunk

Two independent parts, both pure-first:

1. **Compass target.** `compassTargets()` gains
   `{ id: 'terrace', label: 'the north terrace', x, z }` where x/z are the
   centre of the TERRACE box, derived from the box so it cannot drift off the
   slab. The parapet colliders sit on the box edges with the ramp opening in
   the middle of the south edge, so the pathfinder climbs the ramp naturally
   through its step-height rule; the guided travel check confirms a 25-cell
   path ending on the gallery.
2. **Describe option.** `describeState(state, areaId, interactable,
   clockSeconds, options = {})` in src/announce.js gains
   `options.onTerrace`. Only the literal boolean `true` counts (read under a
   try/catch so a throwing getter never breaks the describe key), and the
   sentence "You are up on the north terrace, looking down over the plaza."
   is pushed right after the area line, before the gate sentence. Every
   existing call string stays byte-identical when the option is absent.
   Wired at the three call sites in src/main.js (touch-describe click, the C
   key, and the `api.describe` debug entry) with
   `onTerrace: onTerrace(player.position.x, player.position.z)` from
   src/terrain.js — the same predicate the collision code uses, so the spoken
   fact and the walkable slab cannot disagree.

## Rejected

- Changing `areaAt` to return a `terrace` area: it would fork the plaza's
  area announcement, the ambient chat, the map errand's own area checks and
  several tests that pin `areaAt` on the slab as `plaza`; the describe option
  adds the one missing fact without touching the area model.
- A new compass label on the existing `shop`/`fountain` points: the terrace
  is the only place the errand names that had no point of its own.
- Checking geometry by hand in main.js (a `y > 1` test): the slab's height is
  the terrain's business, and `onTerrace` in src/terrain.js is the owner.

## Evidence

- `tests/announce.test.mjs` — two new tests (33/33 in the file): the sentence
  appears with `{onTerrace: true}` immediately after the area line and is a
  strict suffix comparison against the base string; absent with no option,
  `{}`, `{onTerrace: false}`; only literal `true` counts (`1`, `'true'`, `{}`,
  `[]`, `'yes'` rejected); null/junk/throwing options never throw.
- `scripts/test-round224.mjs` — 7/7 PASS in headless Chrome: compass entry at
  the TERRACE centre, guided travel path 25 ending {x:0.25, z:-14.75},
  describe() on the gallery vs the plaza, the C key and the touch Describe
  button both speaking the sentence into the live region, in-page pure
  describeState checks, screenshot saved (byte size only), no page errors.

## Note on splitting

Both round-224 subagents died at once on pool capacity (HTTP 503 "A request
for this task is already running"), so both parts were done directly in this
session; the two parts were still kept independent (a pure-module change with
its tests, and a main.js wiring change) and unit-tested separately.
