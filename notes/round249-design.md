# Round 249 — the describe key speaks the weather

## The gap

Rounds 247 and 248 gave the shower a voice (the rain bed) and a wet step
underfoot; the world has shown live rain on a 60 s pulse for many rounds
(weather.js). The screen-reader "describe where I am" key (describeState in
announce.js) reported the area, hour, phase and lanterns, but never the live
weather — the one fact about the sky a blind player could not get from it.

## The change

`src/weatherannounce.js` (pure; imports only weather.js) exports
`weatherSentence(seconds)` and `rainFalling(seconds)` plus the constants
`WEATHER_RAIN_SPOKEN` (0.05, equal to weather.js's WEATHER_RAIN_THRESHOLD) and
`WEATHER_STEADY` (0.45). It reads `weatherSchedule(seconds).intensity`:

- below 0.05: `''` (the dry string is unchanged, no noise on every press);
- 0.05 to 0.45: `'Light rain is falling.'` (the day 0.25 and night 0.35 peaks);
- 0.45 and up: `'It is raining steadily.'` (only the dusk 0.55 peak reaches it).

Junk clocks (NaN, Infinity, strings, null, objects) read as dry; the schedule
call is guarded so nothing can throw.

`src/announce.js`'s describeState pushes the sentence right after the time
sentence when a finite clock is passed and the sentence is non-empty, guarded
in its own try/catch. On a dry sky nothing is pushed, so every pre-existing
describe string stays byte-identical.

## The split

The round was planned as two subagents (pure module + tests; browser check
script) plus direct wiring in announce.js. Both subagents returned HTTP 503
("a request for this task is already running") and left no files, so all
parts were done directly, as in rounds 247 and 248.

## Tests

- `tests/weatherannounce.test.mjs` (7): thresholds match schedule constants;
  dry at 0/30/60; day 0.25, night 0.35 light and dusk 0.55 steady; a half-second
  sweep of the 180 s cycle agrees with `weatherSchedule.raining`; wrap in both
  directions; junk clocks dry and never throw; deterministic.
- `tests/announce.test.mjs` (+1): describeState speaks steady rain at t=75,
  light rain at t=15, nothing at t=0, nothing without a clock, and the lit-lane
  sentence is followed by the weather sentence at 17:25 dusk.
- `scripts/test-round249.mjs` (7 browser checks): describe() dry at clock 0;
  dusk peak steady with no double space; day and night peaks light; agreement
  across a 13-clock sweep including wrap; junk never leaks NaN; screenshot;
  no page errors.
- `src/manifest.js` lists `src/weatherannounce.js`; release-manifest 251 files.

## Limitations

- The sentence is binary-ish (light / steady / silent) and does not name wind,
  thunder or the wetness of the ground; the wet ground already has its own
  sound in the footsteps.
- It follows the weather pulse, not a separate player-visible sky state; the
  rain field is drawn outdoors even where the player is under a roof.
