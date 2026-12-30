# Round 263 — the rain bed follows the player's spot at the lane's open ends

## Problem

Rounds 261 and 262 made the visible rain streaks and the spoken/HUD readings
positional: a drop is hidden only under the canopy, and the describe key and
the HUD pill say the rain is on the roof only there. The rain sound bed still
keyed on the area name alone (`rainCoverFactor(area)` in rainbed.js, fed by
`audio.js setArea`), so at the lane's open gate approach (z −17.5..−18.4) and
far dark end (z −24.4..−26) the player stood in open rain hearing the muffled
0.35-factor bed — the one surface still contradicting the visible shower there.

## Rule

`rainCoverFactor(area, point)` in rainbed.js: for the literal `'lane'` area,
the covered factor applies only when the point lies under the canopy box (lane
span plus eave overhang across, ceiling span along — the same box
raincover.js `rainCoverBox` builds); a point outside it hears the open bed
(factor 1). The box is re-derived in rainbed.js from areas.js/laneceiling.js
rather than imported from raincover.js, because raincover.js already imports
this module's factor and the import would cycle. A junk point, a throwing
getter or no point at all keeps the old area-only answer, so existing callers
and tests stay byte-identical. `rainBedGain(seconds, options)` reads
`options.point` and passes it through.

## Wiring

- `audio.js rainGain()` passes the stored `listener` (set by
  `setListenerPosition`, which main.js feeds from the player's position every
  real movement) as the point; `applyListener` now also re-fades the rain bed,
  but only when the cover factor actually changes, so walking in the open
  never schedules a per-step ramp.
- `api.audio.rainBed.gain()` and `.covered()` in main.js pass
  `player.position` to `rainBedGain` / `rainCoverFactor`.

## Checks

- `tests/rainbed.test.mjs`: new round-263 test (factor 1 at both open ends,
  covered factor at (10, −21), junk/hostile point keeps the area rule);
  `tests/audio.test.mjs`: new test driving `setArea('lane')` +
  `setListenerPosition` through the soundscape (muffled under the canopy, open
  at both ends). Suites: rainbed+audio+laneends 92/92 before the browser run.
- `scripts/test-round263.mjs`: 8 browser checks — the pure rule in-page; plaza
  baseline equals `rainBedGain(..., point)`; muffled under the canopy; both
  open ends hear the open bed; an 8-spot sweep of `rainBed.covered()` against
  `rainCoverFactor(area, position)`; screenshot bytes only; no page errors.

## Left out

The audio area label itself (`setArea`) still tracks the rectangle, which is
correct for the lane's crowd murmur (it is about the market, not the roof).
The eave drip sound keys on the eave voices' own distance falloff already.
