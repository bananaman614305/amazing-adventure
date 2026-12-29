# Round 248 — wet stone underfoot

## The gap

Round 247 gave the shower a voice. The ground already carries the weather
visually (wetness.js drives the wet finish and puddles), and a footstep already
changes colour by surface (FOOTSTEP_SURFACES in audio.js). Missing: the step
itself does not sound different on soaked stone than on dry stone, so a blind
player hears no change when the shower arrives and a sighted player's ears
disagree with the glossy paving.

## The change

`src/wetstep.js` (pure, importless) exports `wetFootstep(base, wetness)` and
`wetStepActive(wetness)`. It takes a surface entry `{ cutoff, q, gain }` and
returns `{ cutoff, q, gain, wet }`: wetness clamped to [0, 1], junk wetness
reads as dry, a value at or below WET_STEP_DRY_FLOOR (0.05) is dry. When wet,
the cutoff rises by `WET_STEP_CUTOFF_RISE` (0.45) × wetness, the Q drops by
`WET_STEP_Q_DROP` (0.25) × wetness with a floor at `WET_STEP_MIN_Q` (0.2),
and the gain rises by `WET_STEP_GAIN_RISE` (0.18) × wetness. Every field is
read through a guard so a throwing getter degrades to undefined rather than
escaping; non-finite fields pass through untouched, never NaN.

`src/audio.js` imports `wetFootstep` (no cycle: wetstep imports nothing),
keeps the last reported wetness in `stepWetness`, accepts `wetness` on
`step()` (default: the stored one), applies the shift after the surface
lookup and before the pace/stride cutoff scale, records `wetness` on the
`stepLog` entry, and exposes `setStepWetness(wet)` (clamped, junk → 0).

`src/main.js` reports `surfaceWetness(seconds)` from the same `reportRain`
call (0.25 s step) and exposes `api.audio.wetStep.shift(surface, wetness?)`
and `api.audio.wetStep.wetness()`, both total.

## The split

Planned as three parts (pure module + tests; audio.js wiring + tests; main.js
wiring + browser check). Subagents were not relaunched this round after the
round 247 attempts returned HTTP 503 across the board; the work was done
directly. The browser check ran once on the finished tree.

## Tests

- `tests/wetstep.test.mjs` (7): constants; dry identity; soaked bright /
  loud / lower Q with floor; clamp and junk wetness; hostile/missing base;
  monotonic and deterministic; every surface gain never drops below dry.
- `tests/audio.test.mjs` (+2): a wet step is brighter and louder than the dry
  step on the same surface and stays under the cue ceiling; `setStepWetness`
  drives the default wetness and junk reads as dry. 77/77 pass.
- `scripts/test-round248.mjs` (6 browser checks, 6/6 pass): hook bounded;
  wetness() equals surfaceWetness at the clock just set (min 0 at t=0, max
  0.954 at t=80); dry = stone entry unchanged (750 Hz, q 0.8, gain 1), soaked
  = 1087.5 Hz, q 0.6, gain 1.18; wettest clock shift beats driest; junk
  degrades without NaN; no page errors; screenshot saved by byte size only.
- `src/manifest.js` lists `src/wetstep.js`; release:manifest 250 files.

## Limitations

- The wetness is sampled per player step from the last reported clock, so
  the change is heard at the 0.25 s report granularity — well under a stride.
- Wet steps are a timbre shift, not a separate splash cue; the splash rings
  stay a visual-only effect.
