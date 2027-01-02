# Round 291 — the ending remembers the hitched bunting

## Why

Round 267 gave the lane's middle bunting strand a one-time repair: a player
with Oswin's rope could stand under the sagging strand and hitch it taut, and
the strand has hung square ever since. The epilogue was still silent about it.
A player who finished the story with the bunting tied read a full ending that
never mentioned the rope, for the same reason it used to forget the fountain
coin of round 287: the hitch is neither an errand (no quest row) nor a chore
(`CHORE_ORDER`), only a one-time save flag (`laneBuntingHitched`). Round 290
opened a place for small flag-keyed deeds; the hitch is the second one, and
the ending promises to be composed from what the player actually did.

## Mementos

- `BUNTING_MEMENTO = 'buntingTaut'` — the memento id, exported beside
  `FOUNTAIN_COIN_MEMENTO` so neither the tests nor the browser check hard-code
  it.
- `MEMENTO_LINES.buntingTaut` — one sentence: Oswin's rope was hitched across
  the lane's bunting and the strand hangs square now. It claims only what the
  save records (the knot), never a reward, because the repair pays none.
- The flag is read through the same `flagIsSet` guard as the coin:
  `state.flags.laneBuntingHitched` behind guarded `safeRead` helpers, and only
  strict `true` counts. The flag name is imported from
  `src/buntingrepair.js` (`BUNTING_REPAIR_FLAG`) rather than copied, so the
  ending cannot drift from the repair that sets it.

`mementoLines(state)` pushes the coin first and the hitch second when both
are strictly true, in the order the game grew them rather than the order a
hand-edited save happens to list them. `buildEpilogue` is otherwise unchanged:
the same `mementos` field, nothing added to `sidework`, `branches` or
`closers`.

## Rendering and speech

Unchanged from round 290. `showEpilogue` fills the existing
`#epilogue-mementos` block and hides it when empty, so the two lines sit in
that one block with no new markup. `epilogueAnnouncement` speaks the mementos
after the side work and before the closers in panel order, so a finished
story with both deeds reads: the wick round, the coin, the hitch, then the
Keepers' closer.

## Boundaries kept

- No new state, no quest row, no objective, journal, ambient, world, mesh,
  light, tier or manifest change — no new `src/` file, so `REQUIRED_FILES` is
  untouched. `src/epilogue.js` stays pure: no Three.js, no DOM, no clock, no
  random.
- A save finished before round 291 (no flag) gets no bunting line, and a
  save with only the coin reads exactly as it did in round 290.
- Rewriting the flag to a false or non-true value silences the line again
  without disturbing the coin's.

## Tests

- `tests/epilogue.test.mjs`: three new tests — the bunting memento is silent
  without the flag and appears only when `laneBuntingHitched` is strictly
  true, junk and hostile saves are tolerated, the fixed order is coin then
  hitch, and the mementos never mix with the side work (30 tests total).
- `tests/screenannounce.test.mjs`: one new test — the spoken ending places the
  bunting memento after the side work and before the closers with the coin
  ahead of it (33 tests total).
- `scripts/test-round291.mjs`: browser run — finished story without the hitch
  shows no memento line, a hidden block and a spoken ending that never says
  bunting; the rope hitched through `api.buntingRepair.hitchRope` on the
  strand's own point sets the flag strictly true and produces one `buntingTaut`
  memento shown in the panel, not listed as side work, with branches and
  chore line intact and spoken after the wick round and before the closers;
  the coin tossed afterwards lists `fountainCoin` then `buntingTaut` in the
  epilogue object, panel and speech; truthy non-true flags are not claimed;
  screenshot bytes; zero page errors; tier and adaptive restored.
