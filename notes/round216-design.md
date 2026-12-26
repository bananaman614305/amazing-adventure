# Round 216 design: Oswin's hand-built openings get the standing greeting

## Gap

The standing-greeting pattern (rounds 213-215): `src/dialogue.js` wires
`standingGreeting(state, npcId)` onto every node that opens on an idle
block's text, and onto the hand-built openings of each NPC's talk. The
greeting is appended after the opening text, which stays a strict prefix;
at neutral standing the suffix is the empty string, so a fresh player sees
no change.

Oswin's talk is the one NPC with several hand-built openings still
without it. The fresh node, the nightlight-done node and the sell node
already append it; six openings remain bare:

| line | node | opening |
|------|------|---------|
| 504 | oil trade (`lanterns === 'started'`) | `Lantern oil? The good stuff. ...` |
| 529 | oil carried (`lanterns === 'oil_bought'`) | `The oil is yours to carry. ...` |
| 546 | night order, lane lit | `Oswin nods at the lit lane. ...` |
| 556 | night order, lane dark | `“Dawn put your lanterns out. ...` |
| 565 | night round walked | `“You walked the round and the lane is lit. ...` |
| 614 | lanterns done (`lanterns === 'done'`) | `There you are. My ledger still has your name in it. ...` / `Paid in full. ...` |

These are precisely the nodes a returning player meets mid-errand — the
oil transaction is the first Oswin exchange most players have, the night
round is the endgame trade, and the done branch is where the lantern
quest lands. The faction's words belong on every one of them the same way
they belong on the fresh and nightlight-done nodes.

## Change

Append `${standingGreeting(state, 'oswin')}` after each opening text,
keeping the hand-built text a strict prefix. At neutral standing the
suffix is the empty string, so a fresh player sees no change.

- 504: `` `Lantern oil? The good stuff. ...`. `` gets the greeting after
  the final period.
- 529: `'The oil is yours to carry. You are paying for it one way or another.'`
  gets the greeting after the final period.
- 546: the lit-lane order opening gets it after the closing quote.
- 556: the dark-lane order opening gets it after the closing quote.
- 565: the walked-round opening gets it after the closing quote.
- 614: the done branch's two-variant opening gets it after the chosen line.

No choice labels change; no quest flow changes. The `oswinSellNode`
opening is already covered (it is reached through a choice, not an
opening of `talk()`).

## Tests

One new unit test in `tests/dialogue.test.mjs`, mirroring the
round-213/214/215 shape: for each of the six openings, neutral keeps the
plain line; warm/cold/trusted/hostile appends the exact Market greeting
(`The Market are saying good things about you.`, `Word travels, and the
market have been careful around you since.`, `You have done enough for
the market that nobody questions you now.`, `Every trader in this plaza
has heard of you, and none of it is kind.`) with the neutral line as a
strict prefix. Deltas: warm 30, cold -40, trusted 70, hostile -90 on the
`trade` faction (the done branch's promise path grants no standing; the
night-round settle grants +15 trade, so the walked-settle cases offset
their deltas by -15: warm 45, cold -25, trusted 85, hostile -75 — the
test walks the settle to reach the nightlight-done node, not the walked
node, so only the done branch needs this comment; the walked node is
reached without settling).

## Browser check

`scripts/test-round216.mjs`: boot the real game, walk the lantern quest
to done (start, buy oil for coins, deliver), move next to Oswin and open
his dialogue: at neutral the done opening keeps `Paid in full.` and has
no standing commentary; at warm Market standing the same line stays a
prefix and `The Market are saying good things about you.` is appended.
Screenshot saved by byte size; no page errors.

## Evidence

- Unit focus: dialogue 72/72 (one new test).
- Full unit suite: 2940/2940 (was 2940).
- Browser round check: 7/7.
- Desktop browser suite: 468/468 exit 0.
- Mobile browser suite: 192/192 exit 0 (4 profiles).
- dist rebuilt and committed; dist/src/dialogue.js matches src
  byte-for-byte.
