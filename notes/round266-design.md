# Round 266 — the lane's entry line follows the player's spot

Round 262 taught the lane's spoken readings (weather, damp, eaves, paving) and
round 265 added its puddles: all of them now ask laneends.js whether the spot
is under the canopy or in an open end. The area-entry announcement was the one
remaining lane sentence that still called the whole rectangle "a covered
corridor of stalls". A player stepping through the gate onto the open approach
heard about a roof that is not over them.

- `src/announce.js` `areaAnnouncement(state, areaId, point)` — when the caller
  passes the player's position and `laneOpen(areaId, point)` is true, the lane
  line says the player stands out in the open with no canopy overhead. Under
  the canopy, with no point, with a junk/hostile point and for every other area
  the string is byte-identical to before.
- `describeState` passes `options.spot` through to the entry line.
- `src/main.js` `announceArea` passes `player.position`.
- Tests: `tests/announce.test.mjs` round-266 test (open ends, covered, junk,
  hostile getter, plaza untouched, describe passes the spot).
- Browser: `scripts/test-round266.mjs` 6/6 PASS — pure rule in the served
  bundle; real entry announce via `srLiveText()` at the gate approach says
  "no canopy overhead"; entering under the canopy says "covered corridor";
  describe key agrees; screenshot round266-lane-entry.png 961696 B (size only);
  no page errors.
