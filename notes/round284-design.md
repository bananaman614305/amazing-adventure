# Round 284 — The Lane Wake

Wren the toll clerk has closed the ledger and signed off the arrears, and the
one thing her books cannot tell her is whether the lane truly wakes at dawn.
She offers a last round: walk the market lane in the first light and come back
with what the shutters were doing.

- `src/lanewake.js` (pure) owns the errand. `LANEWAKE_REWARD = { coins: 2,
  factionId: 'trade', delta: 4 }`, `LANEWAKE_READING = 'dawn'`.
  `lanewakeEligible(state)` is true only when `arrears` is done and the
  `laneWake` row is absent or `'none'` (a corrupt row refuses the offer).
  `startLanewake(state)` steps the chore to `started`;
  `walkLanewake(state, reading, previous)` is the act — it only accepts the
  `dawn` reading with `previous === 'night'`, the same dawn-after-night rule
  `fourthmap.js` already applies to Sable's dawn sheet, so the boot clock at 8
  (inside the dawn window) never counts as a night watched end.
  `finishLanewake(state)` closes `walked → done`, pays two coins once (guarded
  by the one-time `lanewakePaid` flag) and adds +4 Market standing. All exports
  are total on junk state.
- `src/main.js`: `checkLaneWake()` runs each frame just before
  `checkMapReadings()` (so on the dawn frame `lastMapReading` still holds the
  previous `'night'`), only while the round is `started` and the player's area
  is `'lane'`. A restart clears `lastMapReading` so the new story's boot light
  cannot inherit the old story's night.
- `src/dialogue.js`: Wren's node offers the round after the arrears "done"
  branch (`I could walk it for you.` → `startLanewake`), opens on the walk
  while it is `started`, and offers `Tell Wren the stalls were open. (2 coins)`
  once `walked` → `finishLanewake`.
- Banks in `src/wrenidle.js` (`wrenWakeOfferOpening`, `wrenWakeReply`,
  `wrenWakeStartedOpening`, `wrenWakeWalkedOpening`, `wrenWakeDoneReply`),
  pinned in `tests/wrenidle.test.mjs`.
- Content tables: `src/state.js` (`CHORE_ORDER` appends `laneWake`,
  `QUESTS.laneWake`), `src/objective.js`, `src/epilogue.js` (side work line),
  `src/terrace.js` (reaction), `src/ambient.js` (`lanewake_done` script and
  `scriptKeyFor`), `src/areas.js` (notice board text), `src/manifest.js`.
- Harness: `scripts/playthrough.mjs` walks the chore end to end through the real
  dialogue; `scripts/reachability.mjs` gains the three chore actions.
- Tests: `tests/lanewake.test.mjs` (9), updated state/wicks/pipnote/dialogue/
  epilogue/ambient/terrace/areas/playthrough/reachability expectations.
  Browser check `scripts/test-round284.mjs` 14/14 PASS (Wren's real menu,
  daytime refusal, night→dawn walk in the lane, report and pay-once, idle
  tail back, screenshot saved and size-checked only).
