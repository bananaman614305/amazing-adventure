# Round 286 — The Porter's Round

Once Wren's lane wake is walked the lane has its answer about the shutters,
and Cob the Lane Porter has one question left that only fresh eyes can settle:
after the first dawn since the stalls opened, are his crates still standing
where he stacked them? He carries the ladder and cannot walk the whole lane and
watch the lane both, so he hands out a slip of stall paper to tally them
against and pays two coins from the Watch's pocket when the count comes back.

- `src/porterround.js` (pure) owns the errand. `PORTERROUND_REWARD = { coins: 2,
  factionId: 'watch', delta: 4 }`, `PORTERROUND_READING = 'day'`,
  `PORTERROUND_PREVIOUS = 'dawn'`, `PORTERROUND_ITEM = 'porter_slip'`.
  `porterroundEligible(state)` is true only when `laneWake` is done and the raw
  `porterRound` row is absent or `'none'` (a corrupt row refuses the offer).
  `startPorterround(state)` steps the chore to `started` and puts the slip in
  the pack, paying nothing; the slip write is guarded and rolled back if the
  pack refuses it. `checkPorterround(state, reading, previous)` is the act: it
  refuses without the slip and only accepts the `day` reading whose previous
  reading was `dawn` — the same `mapReadingAt` / `lastMapReading` pair the lane
  wake reads, so the boot clock's day (no previous reading) and a plain day
  after a day never count. `finishPorterround(state)` closes `checked → done`,
  takes the slip back, pays two coins once (keyed on `porterroundPaid`) and
  adds +4 Watch standing. `reissuePorterSlip(state)` writes another slip only
  while the round is `started` or `checked` and the slip is missing, so a lost
  slip cannot strand a checked round and an ungated call gives nothing free.
  Every export is total on junk state, missing tables, throwing getters and
  hostile readings.
- `src/state.js`: `QUESTS.porterRound` (steps `started`, `checked`),
  `CHORE_ORDER` gains `porterRound` last, the initial quests gain
  `porterRound: 'none'`, `ITEMS` gains `porter_slip`.
- `src/dialogue.js` also offers Cob's re-issue when a live (`started` or
  `checked`) round has lost its slip: the node gains the choice “I’ve lost your
  slip. Will you write another?” that calls `reissuePorterSlip(state)` and
  replies in Cob's voice, so the re-issue the pure module exists for is actually
  reachable in play rather than only from tests. A round holding its slip keeps
  the plain reminder and report unchanged.
- `src/main.js`: `checkPorterRound()` runs each frame after `checkLaneWake()`
  and before `checkMapReadings()` (so `lastMapReading` is still the previous
  reading when the check runs), only while the round is `started` and the
  player's area is `'lane'`. On `changed` it toasts, announces, refreshes the
  HUD and auto-saves.
- Content: `src/objective.js` lines for both steps, `src/epilogue.js` side-work
  line, `src/terrace.js` reaction and label, `src/ambient.js`
  `porterround_done` script (above `lanewake_done`), `src/areas.js` notice
  board lines (done above the lane wake notice), `src/cobidle.js` five banks
  (offer, reply, started reminder, checked opening, done reply), and
  `src/dialogue.js`: Cob's node offers the round once the wake is done, a
  reminder while started, the report while checked, and the plain idle block
  everywhere else.
- Tests: `tests/porterround.test.mjs` (purse shape and chore slot, eligibility,
  start/check/finish rules, the day-after-dawn gate, pay-once on the flag, save
  round-trip, reissue rule, totality on junk and hostile state); `CHORE_ORDER`
  pins updated in `tests/state.test.mjs`, `tests/wicks.test.mjs`,
  `tests/pipnote.test.mjs`, `tests/lanewake.test.mjs`, `tests/epilogue.test.mjs`,
  `tests/playthrough.test.mjs`; new coverage in `tests/ambient.test.mjs`,
  `tests/areas.test.mjs`, `tests/terrace.test.mjs`, `tests/cobidle.test.mjs` and
  `tests/dialogue.test.mjs`; `scripts/playthrough.mjs` walks the round after
  the wake and `scripts/reachability.mjs` gains the four actions. Browser:
  `scripts/test-round286.mjs` drives Cob's real menu, a second-day refusal, the
  dawn→day frame-loop check in the lane and the paying hand-in.
- Manifest: `src/porterround.js` added to `REQUIRED_FILES`, then
  `npm run release:manifest`.
