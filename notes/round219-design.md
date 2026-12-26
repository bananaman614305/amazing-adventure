# Round 219 — the fountain answers, and the compass names the chores

Two gaps found while surveying the plaza after round 218. They are independent
and have no shared file.

## Part A — the plaza's centre was mute

The fountain is the middle of the map: it has a collider (2.15 m), a water
footstep surface, a position-driven audio bed, a compass entry and Mara's own
line ("the lanterns, the fountain, and the peace between them"). It had no
interactable at all, so walking up to it and pressing E said "nothing to use".

New pure module `src/fountain.js`:

- `FOUNTAIN_LOOK = { x: 0, z: 0, range: 4.2 }` — the collider keeps the player
  at 2.15 m, so the reach has to be wider than that: 4.2 m covers arm's reach
  around the rim without swallowing the bench or the work board.
- `fountainHint(state, phase)` -> `'look into the fountain'` (always a string).
- `fountainLook(state, phase)` -> `{ label, line }`. The line is phase-aware and
  truthful:
  - day: the water shows the player's face and the daylight;
  - dusk / night: the four plaza lamps float upside down in the water (the
    plaza lamps light by phase alone — `src/lamps.js`), and with
    `wickGlow(state, phase).lightScale > 1` (wicks trimmed) the flame sits
    steady and bright;
  - anything else falls back to the day line.
  - It never mentions the lane lanterns, so it cannot claim a dark lane lit.
- Total: hostile state (Proxy, junk flags) is swallowed; never throws, never NaN.

Integration: an interactable of kind `'fountain'` in `src/main.js`
`interactables()` — toast + `announce(line)` the same sentence, kind is not in
`ONE_SHOT_KINDS`, touch label `Look`, quality-tier independent (no draw call,
no light, no loop).

## Part B — the spoken compass named neither chore hotspot

`compassTargets()` in `src/main.js` lists the fountain, gate, bench, ledger,
job board, notice board, the lost key and the NPCs. It omits the lane's lamp
post (`LANE_LIGHTING_POST`, 13.4, −24.8) and the plaza's wick spot
(`WICKS_SPOT`, 7, −7) — the two phase-gated chores a blind player has to walk
to. `announceRouteTo('lamp post')` and `startGuidedTravel('wick')` both just
say there is nothing by that name.

Add:
- `{ id: 'lamppost', label: 'the lane lamp post', x: LANE_LIGHTING_POST.x, z: LANE_LIGHTING_POST.z }`
- `{ id: 'wicks', label: 'the plaza wick lamp', x: WICKS_SPOT.x, z: WICKS_SPOT.z }`
  — only while `wicksActive(state)` (the chore exists); the lamp post is listed
  always, like its interactable which answers at any hour.

`scripts/test-round2.mjs` only pins `compass.count >= 10`, so adding two keeps
it green. Tests: `tests/compass.test.mjs` unaffected (pure); a new unit check in
`tests/fountain.test.mjs` plus the browser check `scripts/test-round219.mjs`.
