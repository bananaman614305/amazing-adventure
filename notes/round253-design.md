# Round 253 — the eave drips get their tick (pure module + audio cue)

## Why

Round 252 put the lane canopy's eave drips on screen: beads that detach from the
two gutter lines (x 5.7 / 14.3, z -24.4..-18.4) whenever the shower runs. The
rain has its own bed since round 247, the lane has its murmur, the fountain has
its water — but the drips are silent. A canopy that drips visibly under a shower
and makes no sound reads as a picture of rain, the same way the unroofed lane
read as open sky. This round gives the drip field a quiet, sparse tick: a few
short pitched plinks now and then while the shower is up, louder close by, muffled
behind the north wall, silent when it is dry or the sound is off.

## The pure contract — src/eavedripsound.js

No Three.js, no DOM, no clock reads, no Math.random. Seeded mulberry32 (copied
in, as the other pure modules do). Every export total: junk in, safe finite
value out, never throws, never NaN.

Constants:
- `DRIP_SOUND_SEED` (fixed seed), `DRIP_SOUND_VOICES` (12), `DRIP_SOUND_MAX_VOICES`
  (32), `DRIP_SOUND_MIN_PERIOD` (1.6 s), `DRIP_SOUND_MAX_PERIOD` (4.2 s),
  `DRIP_SOUND_MIN_HZ` (900), `DRIP_SOUND_MAX_HZ` (1700),
  `DRIP_SOUND_MAX_GAIN` (0.06), `DRIP_SOUND_FULL_DISTANCE` (1.2 m),
  `DRIP_SOUND_MAX_HEAR_DISTANCE` (10 m), `DRIP_SOUND_MAX_WINDOW` (0.5 s),
  `DRIP_SOUND_MAX_EVENTS` (3),
  `DRIP_SOUND_PHASE_GAIN = Object.freeze({ day: 0.6, dusk: 1, night: 0.75 })`.

Functions:
- `eaveDripVoices(options = {})` → array of `DRIP_SOUND_VOICES` (or `options.count`,
  clamped 0..32, floor) frozen voice descriptors `{ x, z, period, phase, pitch }`.
  Positions are taken from `dropsSpawns({ keepOuts: dropsDefaultKeepOuts() })`
  (lanecanopydrops.js) — every stride-th spawn, so every voice hangs on one of
  the two eave lines inside the covered span and respects the keep-outs.
  `period` in [MIN_PERIOD, MAX_PERIOD], `phase` in [0, period), `pitch` (Hz) in
  [MIN_HZ, MAX_HZ]. Deterministic: same options → bit-identical array. The
  stride is pushed off an even value (96/12 = 8 → 9): dropsSpawns alternates
  eave lines by index, so an even stride selected only the west line; the odd
  stride gives 6 voices per eave.
- `eaveDripGain(voice, listener, options = {})` → grant in [0, DRIP_SOUND_MAX_GAIN].
  `options`: `{ seconds, muted, volume, phase }`. Intensity is
  `dropsIntensity(seconds)` from lanecanopydrops.js; below `DROPS_MIN_INTENSITY`
  the gain is 0 (the wetness residue never ticks). Distance gain is 1 within
  `DRIP_SOUND_FULL_DISTANCE`, falls linearly to 0 at `DRIP_SOUND_MAX_HEAR_DISTANCE`,
  0 beyond. Multiplied by `murmurOcclusion(listener.x, listener.z)` (occlusion.js)
  so the plaza behind the north wall hears a muffled tick, by
  `DRIP_SOUND_PHASE_GAIN[phase]` (unknown → day), by clamped volume and by the
  intensity itself. Junk voice / listener / seconds → 0. `muted` only when
  literally true. Never throws.
- `eaveDripPan(voice, listener, yaw)` → `stepPan(listener, voice, yaw).pan`
  (step-pan.js), finite, centred when the listener is right on the voice.
- `eaveDripEvents(options = {})` → array of due ticks in the half-open window
  `(from, to]`: `{ at, x, z, gain, pan, pitch, voice }` frozen, sorted by `at`.
  `options`: `{ from, to, voices, listener, yaw, seconds, muted, volume, phase }`.
  A non-finite from/to, `to <= from`, or `to - from > DRIP_SOUND_MAX_WINDOW`
  returns `[]` (a clock jump or a pause must not burst ticks). `seconds` defaults
  to `to` and is what intensity is read at. `voices` defaults to
  `eaveDripVoices()`. Ticks with gain 0 are dropped. At most
  `DRIP_SOUND_MAX_EVENTS` events are returned (the earliest ones). Tick time:
  `at = phase + k * period` for integer k, the first strictly after `from` and
  not after `to`.
- `eaveDripEnabled(intensity, tier)`? Not needed: the tick is a tiny one-shot
  cue like the footsteps, which the low tier still plays.

## The audio cue — src/audio.js

`DRIP = { length: 0.07, attack: 0.002, release: 0.06 }` and a soundscape method
`drip({ gain = 0, pan = 0, pitch = 0 } = {})`:
- silent (false) when muted, unstarted, no ctx/master, non-positive gain;
- a sine oscillator at the clamped Hz (900..1700, fallback 1200) with a fast
  attack and exponential decay, through a StereoPanner when the context has one;
- records `{ at, gain, pan, pitch }` (frozen) in a ring (cap 32) and raises a
  count, readable with `dripLog()` and cleared (entries only) with
  `clearDripLog()`.

## The world hook — src/main.js

Frame loop: after the clock advances, report the window `(lastDripSecond, clockSeconds]`
(only when the step is 0 < d <= DRIP_SOUND_MAX_WINDOW; a forced setClock jump
re-bases the pointer without firing), via `eaveDripEvents`, and hand each event to
`sound.drip({ gain, pan, pitch })` when `sound.started` (and `sound.enabled`).
`api.audio.drip(opts)`, `api.audio.dripLog()`, `api.audio.clearDripLog()`, and a
debug hook `api.audio.eaveDrip = { gain: () => number, events: (from, to) => [...] }`
that read the pure module without an AudioContext.
