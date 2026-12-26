# Round 213 design — the lane nodes append the Market standing greeting

The idle modules are pure data: they read live state and remembered topics,
but deliberately know nothing about factions. The standing greeting — the
one-line suffix that tells the player how the NPC's faction sees them — is
wired in `src/dialogue.js` where each node opens on the idle block's text.
Every such node appends `standingGreeting(state, npcId)` to the idle text,
because the greeting reflects the faction, which the pure module cannot.

## The gap

The survey walked every NPC's node and found the pattern held almost
everywhere. Three nodes broke it:

- **Cob's node** (his whole `talk()`) opened on `cobIdle`'s text bare.
- **Wren's tail node** — the one that opens after both the ledger and the
  arrears quests are done — opened on `wrenIdle`'s text bare.
- **Pip's done node** — the `status === 'done'` branch of the cheer errand —
  opened on `pipIdle`'s text bare.

Those are precisely the nodes a returning player meets most: Cob's node is
the lane porter's only conversation, the ledger+arrears tail is where the
lane's story ends, and Pip's done node is what the player hears once the
lantern errand is closed. At neutral standing the greeting is the empty
string, so the fix changes nothing for a fresh player; at any moved
standing the faction's words now ride on the opening instead of being
silently absent. The greeting is appended after the idle text, not in place
of it: the structural check is `neutralText` is a strict prefix of the
warm/cold/trusted/hostile text, and the warm text adds exactly one suffix
sentence, so the greeting can never arrive detached from the idle opening.

## The fix

Three sites in `src/dialogue.js` now append the greeting:

- Cob's node: `` `${idle.node.text}${standingGreeting(state, 'cob')}` ``
- Wren's tail node: `` `${idle.node.text}${standingGreeting(state, 'wren')}` ``
- Pip's done node: `` `${idle.node.text}${standingGreeting(state, 'pip')}` ``

All three NPCs belong to the Market (trade) faction, so the suffix wording
is the market one at each tier: "The Market are saying good things about
you." / "Word travels, and the market have been careful around you since."
/ "You have done enough for the market that nobody questions you now." /
"Every trader in this plaza has heard of you, and none of it is kind."

## Tests

`tests/dialogue.test.mjs` gains two tests:

1. the lane nodes open on the idle text and append the Market standing
   greeting — walks cob (any state) and wren's tail (ledger and arrears
   both done) through neutral and warm/cold/trusted/hostile standings and
   asserts, for each, that neutral keeps the plain idle line and the moved
   standing keeps the idle line as a strict prefix and adds exactly the
   faction suffix;
2. Pip's done node keeps the idle opening and appends the Market greeting —
   the same neutral-prefix + warm-suffix assertion on the cheer-done node.

## Evidence and sequence

- `node --test tests/dialogue.test.mjs` — the two tests pass, file green
  (70/70; factions tests separately 98/98).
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