# Round 212 design — Halden's key answer stops naming a captain

## The lie

Halden the Guard's done branch (`src/dialogue.js`, the `status === 'done'`
block that opens every post-key conversation) offered *"Who else has a
key?"* and answered *"Mara, the captain, and me. That is the whole list, and
it stays that way."* There is no captain anywhere in the game — a grep for
"captain" across `src/`, `tests/`, `scripts/` and `index.html` finds nothing
but that line. It was a fixed, hand-written line naming a person the world
does not contain: the exact fabrication the honesty audit exists to catch.
It also claimed a "whole list" of key-holders at the precise moment the
record said the opposite: the player had just found the lost key in the
grass and returned it, and `returnKey` removes `brass_key` from the pack and
marks the quest `done`. After the return, the only key to the gate is the
one back at Halden's belt.

## The fix

Replace the fabricated sentence with a node that reads live state through the
helpers the dialogue already owns:

- *"No one, now. You found my key and brought it back — that is the only
  key to the gate, and it stays at my belt."* — the answer names no one who
  is not in the world, and the second half is true by construction: the
  quest record says the key was found and returned.
- *"But the Watch remembers what you carried it through. If Oswin has been
  weighing your debt or owing you a favour, that is yours to call in, not
  mine."* — the node spreads `[...markerChoice(state), ...favourChoice(state)]`
  into its choices. Those helpers already check `hasItem(state, 'oswin_marker')`
  and `hasPerk(state, 'oswin_favour')` and render the real standing-adjusted
  labels ("Call in Oswin's marker — 2 coins, …", "Call in Oswin's favour —
  3 coins, …"), so an owed redemption is offered exactly when it exists and
  never otherwise. Before this change the done branch offered no redemption
  at all, so a player holding Oswin's marker had to walk to Oswin to spend it.

The tally hand-off line in the same block ("I will pay for the tally. Two
coins…") was audited in the same pass: `TALLY_REWARD` in `src/state.js` is
`{ coins: 2, …}`, so the spoken number is honest and the line is untouched.

## Tests

`tests/dialogue.test.mjs` gains six tests against the new node, mirroring the
round-189 honesty pattern (build state via `createInitialState` →
`startKey` / `pickUpKey` / `returnKey`, open `startConversation(state,
'halden')`, read the choice, assert on the reply and the choices it carries):

1. the answer names no fabricated second holder (matches "no one", rejects
   "captain" and "Mara");
2. the marker choice appears with its real "2 coins" label and is spendable
   (marker consumed, coins +2);
3. the favour choice appears with its real "3 coins" label when the perk is
   held;
4. with nothing owed the node offers no redemption choices;
5. the question is not offered before the key is returned (it lives only in
   the done branch);
6. the marker is spent once — a second visit offers no marker choice.

## Evidence and sequence

- `node --test tests/dialogue.test.mjs` — the six tests pass, full file green.
- Commit the design note + sources; `node scripts/build-preview.mjs` for
  `dist/` (clean tree required); commit; checkpoint `GRUNT_STATUS.md`.
- `node --test tests/*.test.mjs` — full unit suite.
- Desktop and mobile browser suites once each this round (`npm run
  test:browser`, `npm run test:mobile`), one at a time.
- Trusted release verifications (`tests`, `browser`, `mobile`) against the
  clean HEAD, then `grunt-release prepare` / `review` / `advance` toward
  PR #85.
- Round-211's release `0ba6a1fe` sits at PR #84 and rounds 208–210 share
  PR #83 — host-side, polled, not blocking.
