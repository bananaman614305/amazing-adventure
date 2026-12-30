# Round 250 — the HUD clock pill names the weather

## The gap

Rounds 247–249 gave the shower a voice (the rain bed), a wetter step and a
spoken sentence on the describe key. The screen side was still silent: the HUD
clock pill (index.html `#clock`) shows the phase and the hour and nothing
about the live rain, so a sighted player at the dusk shower sees "DUSK 19:30"
with no sign that it is raining, while the sound, the ground and the spoken key
all say it is.

## The change

- `src/hudweather.js` (pure; imports only weather.js):
  - `HUD_WEATHER_LABELS = { dry: 'Clear', light: 'Rain', steady: 'Rain' }`,
    `HUD_WEATHER_COVERED = 'on the roof'`, `HUD_WEATHER_OPEN = 'falling'`.
  - `weatherHUDLabel(seconds)` — the same pulse as the visible field and the
    rain bed: dry below 0.05, `Rain` from 0.05 to 0.45, `Rain` above (a single
    label; the thresholds are kept so the module follows the schedule).
  - `weatherHUDVisible(seconds)` — true exactly while `weatherSchedule.raining`.
  - `weatherHUDPhrase(area)` — `'on the roof'` for the covered `lane`, else
    `'falling'` (own-property lookup, so `constructor`/`__proto__` are open).
  - `weatherHUDText(seconds, area)` — `'Rain falling'`, `'Rain on the roof'`,
    or `''` when dry.
  - Total: junk clocks dry, junk areas open ground, no NaN.
- `index.html` adds a `#clock-weather` span inside the pill (reusing `.phase`
  with a cool tint, hidden by default), placed after the time so the pill
  reads `DUSK 19:30 RAIN FALLING 6`.
- `src/main.js` `refreshHUD()` paints the slot from the same rule and hides it
  when dry (so the pill stays as quiet as before on a clear day); the new
  `api.weatherHUD()` debug hook returns `{ text, visible, area }`, total.
- `src/manifest.js` lists `src/hudweather.js` (252 required files);
  release-manifest regenerated.

## The split

Planned as two subagents (pure module + tests; browser check). Subagents
returned HTTP 503 in round 249, so the split was not relaunched this round
and everything was done directly, as in rounds 247–249.

## Tests

- `tests/hudweather.test.mjs` (8): labels; label at the peaks; visibility
  agrees with `weatherSchedule.raining` over a half-second sweep; open ground
  phrase; lane phrase; junk clocks/areas (including inherited property names
  and a hostile getter value); wrap both ways; determinism.
- `scripts/test-round250.mjs` (8 browser checks): slot hidden at clock 0;
  dusk peak open ground `Rain falling` with no doubled space after collapsing
  source whitespace; lane `Rain on the roof`; day/night peaks rain and dry
  seconds hidden; agreement across a 13-clock sweep (allowing for the live
  clock advancing between `setClock` and the read); identical on the low tier;
  screenshot; no page errors.

## Limitations

- The pill is a text label only (no icon or animation) and says nothing about
  the wetness of the ground, which the footsteps already voice.
- The lane is treated as covered from `areaAt` alone, matching `rainbed.js`'s
  rule; the terrace and house eaves are not treated as covered.
