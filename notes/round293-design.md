# Round 293 — The Ending Remembers Wren's Vouch

## Why

Round 169's lane favour is spent once the player hands the dyed cord to Wren,
the toll clerk (round 171). Like the fountain coin (round 287) and the bunting
hitch (round 291) it is a one-time deed recorded only in a save flag
(`laneVouched`) with no quest row and no outcome; the only other trace is a
standing gain the ledger already prices. The ending named the ledger branch but
never the word Wren spoke for the player, so round 293 adds the vouch as the
third memento, beside the coin and the hitch.

## The reaction

- `VOUCH_MEMENTO = 'laneVouched'` — the id matches the save flag, which is
  what the vouch actually leaves behind (the same choice round 291 made with
  `buntingTaut`; the coin's id stays `fountainCoin`).
- `MEMENTO_LINES.laneVouched` — Wren took the cord, spoke the player's name up
  and down the lane; the cord is knotted through her ledger and the Market
  remembers. It claims only what the vouch does (no coins, no rival slighted).
- The flag is `LANE_VOUCH_FLAG` imported from `src/lanevouch.js`; that module
  imports only `state.js`, `lanehelp.js` and `factions.js`, so the import adds
  no cycle. Strict `=== true` through the same `flagIsSet` guard as the other
  two mementos.

## Ordering

`mementoLines` pushes coin, hitch, vouch — the order the rounds grew them.
The order never depends on save key order. `buildEpilogue`, the panel block,
`#epilogue-mementos` and `epilogueAnnouncement` consume `mementos` unchanged.

## Boundaries kept

- No new `src/` file, no manifest change. No new state, flag, quest row, mesh,
  light, world, ambient, economy or tier change. The module stays pure.
- Junk state, non-true flag values, throwing getters and frozen flag tables
  read as no vouch; holding the cord in the pack is not a vouch until Wren
  takes it.

## Tests

- `tests/epilogue.test.mjs`: three new tests — truthiness guard and hostile
  saves, the real `wrenVouchesForYou` path sets the flag and yields the
  memento (holding the cord does not), and the three-memento order with none
  of them in the side work or the branch lines.
- `tests/screenannounce.test.mjs`: the vouch is spoken after coin and hitch and
  before the closers, and its sentence is never spoken without the flag.
- `scripts/test-round293.mjs`: 17-check browser run on the booted page.
