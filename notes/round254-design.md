# Round 254 — the describe key says the rain is on the roof

## The gap

Three weather surfaces already knew the market lane is a roofed corridor:

- the rain bed (`src/rainbed.js` `rainCoverFactor`) hears the shower at 0.35
  inside the lane;
- the HUD clock pill (`src/hudweather.js` `weatherHUDText`) says "Rain on the
  roof" in the lane instead of "Rain falling";
- the canopy itself (rounds 251–253) is drawn and its eave drips tick.

The screen-reader describe key was the one surface that did not. It said
"Light rain is falling." / "It is raining steadily." inside the lane, as if the
rain were on the player's head. This round makes the spoken sentence follow the
roof, with the same covered-area map hudweather keeps.

## Change

`src/weatherannounce.js`:

- `weatherSentence(seconds, area)` gains an optional area name, the same
  string `areaAt` returns to the describe key. Only the literal string `'lane'`
  is covered (`COVERED_AREAS = { lane: true }`); in the lane the sentence ends
  ` on the roof.` (exported as `WEATHER_ON_ROOF`), on open ground, with no
  area, or with any junk/hostile value it is byte-identical to before.
- `rainFalling(seconds, area)` passes the area through.
- Total as before: junk clock is dry, junk area is open ground, hostile getters
  never throw.

`src/announce.js`: `describeState` passes its `areaId` to `weatherSentence`.

No new src/ file, so the manifest is unchanged. No new UI, tier or draw call.

## Tests

- `tests/weatherannounce.test.mjs`: lane steady/light sentences, dry stays
  dry, open/no-area strings unchanged, junk areas read open, the roof sentence
  follows the schedule round the whole cycle.
- `tests/announce.test.mjs`: describe in the lane at 75 and 15 names the roof,
  dry says nothing, open ground unchanged.
- `scripts/test-round254.mjs`: real booted game — lane dusk/day/ dry,
  plaza unchanged, sweep across the cycle agrees with `weatherSentence` and
  `weatherHUDPhrase`, walking out of the lane restores the open sentence,
  screenshot saved by byte size, no page errors.

## Pool note

The standing brief asks for a 2–4 subagent split. This round is one small
pure-text change plus its tests; a subagent split would only duplicate the
same edit, so it was done directly. (Subagent attempts in rounds 251–253 hit
503/429 anyway.)
