# Round 247 — the rain has a voice

## The gap

The world has drawn the weather for many rounds: falling streaks, splash
rings, puddles that fill and dry, wet stone and the soundscape only ever had
the day-phase drone, the lane's market murmur and the fountain's water. A
shower the player can see and not hear reads as a picture of rain, not as
weather.

## The change

One pure module owns the number the audio graph needs. `src/rainbed.js`
exports `rainBedGain(seconds, { muted, volume, area })`, which reads
`rainIntensityAt(seconds)` from `weather.js` (the same 60 s pulse the streaks
and splashes ride) and scales it by `RAIN_BED_MAX_GAIN` (0.04), the master
volume, and the area's cover factor: the lane hears the shower at
`RAIN_BED_COVERED_FACTOR` (0.35) of open ground because it is a roofed
corridor of stalls. Every export is total: a junk clock or volume is silence,
a junk area is open ground, a hostile options object falls back to the
defaults, and only a literal `true` mutes. A silence floor (1e-6) turns the
pulse's floating-point crumbs at the zero crossings into a clean 0.

`src/audio.js` builds a fourth bed alongside the lane and fountain beds: a
looping noise buffer through a bandpass (1900 Hz, Q 0.45) whose gain node
follows `rainBedGain` via `setRain(seconds)` (a 0.4 s fade). It is torn down
with the other beds on `stop()`, and `setEnabled`, `setVolume`, `setArea` and
`setPhase` re-fade it. `src/main.js` reports `clockSeconds` at the two
`paintWeather` sites, gated to a 0.25 s step so the fade is not rescheduled
every frame, and exposes `api.audio.rainBed.gain()` and
`api.audio.rainBed.covered()` for browser checks (both read the pure module at
the last reported clock second, total on junk).

## The split

The work was scoped into three independent parts (pure module + unit tests;
`audio.js` bed wiring + tests; `main.js` wiring + browser check). All three
subagents were retried in parallel and each returned HTTP 503 ("a request for
this task is already running") from the free pool, so the work was done
directly and the browser check once on the finished tree.

## Tests

- `tests/rainbed.test.mjs` (9 tests): bounds; silence at t=0 and 30; dusk
  peak 0.55 × MAX at t=75 above the day peak; mute literal-true only; lane
  factor and junk areas; volume linear/clamp/junk; junk clocks; hostile
  options; full-cycle sweep; determinism.
- `tests/audio.test.mjs` (+4): the bed exists (bandpass 1900/0.45) and is
  silent at clock 0; `rainBedGain()` follows pulse, volume, mute and the lane
  roof; `setRain` keeps the last good clock on junk and schedules a fade when
  started; `stop()` tears the rain bed down too. 75/75 pass.
- `scripts/test-round247.mjs` (7 browser checks, 7/7 pass): the hook is
  bounded; clock 0 silent; clock 75 louder than 15 and equal to the pure rule
  at the soundscape's volume (0.7); the lane scales the gain by 0.35; the
  plaza returns to 1; no page errors; screenshot saved by byte size only.
- `src/manifest.js` lists `src/rainbed.js`; `release:manifest` reports 249
  required files, all present.

## Limitations

- The bed is heard only after the audio context starts (a user gesture),
  which is the soundscape's existing rule; the debug hook reads the pure
  number without starting audio.
- The lane's cover is a single area factor, not an opening-distance falloff;
  the lane bed already does the distance falloff and stacking two rules for
  one roof would double-count.
