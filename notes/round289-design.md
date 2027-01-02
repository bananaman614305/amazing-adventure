# Round 289 — Sable's terrace reaction to the wished coin

## Why

Round 287 let the player toss one coin into the plaza fountain and round 288
made the plaza speak of it (the look, Mara's reply, the pair's day-time
exchange). The terrace is the one spot that can see the basin whole at every
hour, and Sable is the character who says what the terrace sees — yet after a
wish his menu was silent about the one new thing in the square. This round
gives the coin a terrace reaction without giving it a quest.

## The flag-keyed reaction

Every other entry in `src/terrace.js` is keyed to a quest row in
`state.quests` and shows only while that row is not `'none'`. The wish writes
no quest row — only `state.flags.fountainWish` — so the coin reaction is
keyed to the flag instead:

- `REACTIONS.fountainCoin` — the line: a brass coin in the fountain, one side
  turned up, seen from above. It names only what the terrace can see and
  never claims who threw it or what was wished.
- `REACTION_LABELS.fountainCoin` — `'What is that in the fountain?'` (31
  chars, shorter than the reply, like every other label).
- `FOUNTAIN_COIN_REACTION = 'fountainCoin'` — the key, exported so the tests
  and the browser check do not hard-code it.
- `fountainCoinTossed(state)` — reads `flags.fountainWish === true` through
  the module's existing `flagsTable`/`read` guards, so a throwing getter
  reads as no coin.

`terraceReaction(state, 'fountainCoin')` returns the line only when the
terrace has been seen **and** the flag is strictly `true`. `terraceReactions`
appends the entry after every quest reaction, since there is no quest order
to place it in; the reaction block already leads Sable's menu, so the coin
shows at the top of the list behind any live quest reaction.

## Boundaries kept

- No new state, no quest row, no objective, journal, epilogue, ambient or
  manifest change: the coin is not an errand.
- No Three.js, no clock, no random; the module stays pure and total.
- The existing invariant — `REACTION_LABELS` keys equal `REACTIONS` keys —
  holds without special-casing because the coin is in both tables.
- Rewriting the flag to anything but `true` (or deleting it) silences the
  reaction again; a hand-edited save cannot keep a coin the water lacks.

## Tests

- `tests/terrace.test.mjs`: two new tests (13→18 total in the suite with the
  new ones): the flag-keyed presence/absence, menu placement after active
  quest reactions, no quest row written, the label rule, and totality on
  junk, non-`true` flag values and throwing flag getters.
- `scripts/test-round289.mjs`: 11-check browser run — no coin → no entry;
  wish via `api.fountainWish.perform()` → last reaction, no quest row; real
  Sable dialogue offers "What is that in the fountain?" and answers; the
  rebuilt menu keeps the entry in the reaction block and after a live quest
  reaction; clearing the flag silences it; screenshot bytes; page errors 0;
  tier and adaptive restored.
