# Round 292 — Sable sees the hitched bunting

## Why

Round 267 let the player hitch Oswin's rope taut across the lane's middle
bunting strand; round 291 made the ending remember it. Two places in the game
now speak of that one-time deed: the epilogue and (since round 268) the plaza
pair by day. Sable, on the north terrace, is the one character who draws what
the plaza looks like from above, and round 289 gave him a reaction keyed to
the fountain coin's flag rather than a quest row because the coin leaves no
quest row behind. The bunting hitch leaves no quest row either, so round 292
gives it the same kind of reaction: a line the terrace can see, a short
question in the menu, and nothing claimed that the save does not record.

## The reaction

- `BUNTING_REACTION = 'buntingTaut'` — the reaction key, exported beside
  `FOUNTAIN_COIN_REACTION`. The name matches the epilogue's memento id but
  nothing in `state.quests` ever holds it; it is just a key into `REACTIONS`.
- `REACTIONS.buntingTaut` — Sable's line: the middle of the lane bunting hangs
  square now, tied with a good length of rope, the pennants lying straight. It
  says what the terrace sees and never who tied it or what it paid (nothing).
- `REACTION_LABELS.buntingTaut = 'Who fixed the bunting?'` — the menu button,
  under 40 characters and shorter than the line, like every other label.
- The flag is `BUNTING_REPAIR_FLAG` imported from `src/buntingrepair.js`, read
  through the same defensive `flagsTable`/`read` guard as the coin and only
  when strictly `true`. `src/buntingrepair.js` imports only `lanecarries.js`
  and `state.js`, so the import adds no cycle.

## Ordering

In `terraceReaction` the bunting key mirrors the coin: live only while the flag
is set. In `terraceReactions` the bunting entry is appended after the coin
entry, so the menu reads: quest reactions in state order, then the coin (the
older round), then the bunting. Whichever flag is set alone still appends its
entry at the end. `dialogue.js` feeds every entry to Sable's menu unchanged;
nothing else in the menu, the dialogue wiring or the `seen_terrace` rule
changes.

## Boundaries kept

- No new `src/` file, so no manifest change. No new state, flag, quest row,
  mesh, light, world, ambient, economy or tier change.
- The module stays pure: no Three.js, no DOM, no clock, no random.
- Junk state, a not-yet-seen terrace, non-true flag values (`1`, `'true'`, an
  object, `null`) and throwing getters on `flags` or the flag all read as no
  hitch; the menu simply does not show the choice.

## Tests

- `tests/terrace.test.mjs`: two new tests (20 total) — the bunting reaction
  appears only when the flag is strictly true, sits after the coin and after
  any quest reaction, claims only the knot (no "you tied"), and writes no
  quest row; totality on junk, non-true values, throwing getters and
  determinism.
- `scripts/test-round292.mjs`: browser run — no hitch, no reaction, no menu
  entry; the rope hitched through `api.buntingRepair.hitchRope` puts the
  bunting choice last in Sable's real menu and his reply names the bunting and
  the lane; with a quest reaction live the quest leads and the bunting
  follows; with the coin tossed the list is `fountainCoin` then `buntingTaut`;
  clearing the flag silences it; screenshot bytes; zero page errors; tier and
  adaptive restored.
