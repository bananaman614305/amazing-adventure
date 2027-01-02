# Round 294 — The Plaza Overhears Wren's Vouch

## Why

Round 171 lets the player hand Wren the lane's dyed cord and have her speak
for them, once, recorded only in the save flag `laneVouched`. Rounds 292 and
293 made Sable and the ending remember it, but the street-level echo every
other flag-keyed deed already has — the overheard plaza pair — was missing:
by day the pair had lines for the hitched bunting (round 268) and the wished
coin (round 288), and nothing for the vouch. Round 294 adds the third
day-time flag rung, the quietest of the three.

## The script

`SCRIPTS.lane_vouched`, a three-line exchange in the shared ladder's usual
`a, b, a` shape: Wren spoke for the newcomer up and down the lane; she does
not give her word cheaply and somebody handed her the lane's cord for it;
the lane owes them a good word and Wren has put their name in the book. It
claims only what the vouch does: the cord handed over, Wren's word, the
Market's regard — no coins, no rival slighted, no quest row.

`laneVouched(state)` reads `state.flags.laneVouched === true` behind a
try/catch, the same defensive read as `laneEverLit`, `laneBuntingHitched` and
`fountainCoinTossed`, so a hostile getter never wedges the conversation.

## The ladder

By day only, below `fountain_coin` and `bunting_taut` and above
`beyond_gate`: a spoken word is newer news than the road's old rumour but
less than a coin in the fountain or a repaired strand. Every errand rung
still outranks it. Dusk and night keep the lamp lines.

## Boundaries kept

- No new `src/` file, so no manifest change. No new state, flag, mesh, light,
  world, economy or tier change. The module stays pure.
- Junk state, non-true flag values and throwing getters read as no vouch;
  merely holding the cord in the pack is not a vouch.

## Tests

- `tests/ambient.test.mjs`: a reachability walk through the real
  `wrenVouchesForYou` path, and a new test pinning the rung's place on the
  day ladder, the strict-true read, hostile flags, the script shape and
  wording, the pair selector and determinism.
- `scripts/test-round294.mjs`: 10-check browser run on the booted page.
