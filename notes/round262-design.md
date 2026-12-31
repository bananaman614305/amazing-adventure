# Round 262 — the lane's covered readings stop at the canopy's open ends

## Problem

Rounds 251–261 built the lane's roof story: the rain is hidden by the canopy
(rainroof), the covered deck stays damp (raincover), the eave drips hang over
only the covered span (laneceiling), the muffled bed keys on the area. Every
spoken and HUD rule, though, keyed on the area name alone: anything inside the
lane rectangle (x 6..14, z −26..−17.5) read as roofed. The canopy only spans
z −24.4..−18.4, and its overhang box is x 5.7..14.3. The gate approach
(z −17.5..−18.4) and the far dark end (z −24.4..−26) are open sky under the
same label: a player standing there heard "Light rain is falling on the roof."
and "The cobbles are damp under the roof." while the rain hit them and the
base `lane-floor` showed the open-sky finish there. The floor and the wet step
were already positional (`groundWetness(seconds, x, z)`); the words were not.

## Rule

New pure module `src/laneends.js`:

- `lanePoint(point)` — `{x, z}` copy when both are finite numbers, else null.
- `laneCovered(area, point)` — true only for literal `'lane'` when the point is
  under `rainCoveredPoint` (raincover.js's box, the same one the hidden rain
  streaks and the covered deck finish read), or when no usable point is given
  (the old area-only answer, so tools and tests without a position stay
  byte-identical).
- `laneOpen(area, point)` — literal `'lane'`, a usable point outside the box.

A junk point (`NaN`, strings, a hostile getter, a boxed String area) falls back
to the area-only answer and never throws.

## Wiring

- `weatherSentence(seconds, area, point)` — roof phrase via `laneCovered`.
- `groundDamp/groundSentence(seconds, area, point)` — damp-under-roof via `laneCovered`.
- `eaveDrips/eaveSentence(seconds, area, point)` — eave sentence via `laneCovered`.
- `pavingSoaked/pavingSentence(seconds, area, point)` — soaked paving for the plaza
  or `laneOpen`.
- `weatherHUDPhrase(area, point)` / `weatherHUDText(seconds, area, point)`.
- `describeState(..., options.spot)` passes the spot to the four sentences;
  `src/main.js` passes `player.position` for the describe key (Key C, touch
  describe, `api.describe`) and the HUD pill (`refreshHUD`, `api.weatherHUD`).

## Checks

- `tests/laneends.test.mjs`: 8 tests (centre covered, both open ends open,
  closed box edge, other areas, no point = old answer, junk point, junk area,
  determinism). Each of the five announce suites gained a round-262 test; the
  announce suite proves describeState with `spot` at the open ends, under the
  roof, and with no/junk/hostile options.
- `scripts/test-round262.mjs`: 8 browser checks — covered spot at t=75 keeps
  roof/damp/eave; gate approach and far end at t=75 read open sky + soaked
  paving; open end at t=15 light rain, dry clocks quiet; HUD pill phrase at
  both ends; a sweep of 8 spots × 14 clocks agreeing with the pure rules;
  screenshot bytes only; no page errors.

## Left out

The rain bed's cover factor (`rainCoverFactor(area)` in rainbed.js) and the
audio area label (`setArea(area)`) remain area-only; `api.rainBed.covered` is
still the area's factor. A later round can make the muffled bed positional.
