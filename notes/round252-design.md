# Round 252 — the lane canopy's rainy-day read

## Why

Round 251 gave the market lane a visible roof and round 250 gave the HUD pill
its rain-on-the-roof words; the lane's rain bed (round 247) already fed the
shower. What was still missing was the one thing a roof does in the rain: it
sheds the water. This round puts the eave drips under the two gutter lines so
the canopy's claim is read by the eye while the shower is running.

## The pure module (src/lanecanopydrops.js)

Everything that could be decided without a GPU lives here: the gutter height,
the two eave x lines, the seeded bead slots, the keep-out spans, the bead life
and the intensity/density that ride the same weather clock as the rain bed and
the splashes.

- `dropsGutterY()` is the roofedge.js drip lip for the lane planes:
  `2.806150168756118`, derived from the canopy geometry (plane centre 3.46915,
  half width 4.3, pitch 0.22, eave underside 2.89 less the drip lip drop).
- `dropsEaveXs()` is `[5.7, 14.3]`, the lane's two covered edges.
- `dropsSpawns({ count, keepOuts })` seeds `DROPS_COUNT = 96` slots (cap 256)
  alternating west/east curtains, z spread over the lane span `-24.4..-18.4`,
  x jitter ±0.28 around the gutter, rejecting any slot that lands over a
  keep-out.
- `dropsDefaultKeepOuts()` derives per-lantern (`half = |x-gutter| - 0.28`,
  `zHalf = 0.7`) and per-prop (`half = distance to nearest gutter - 0.28`,
  `zHalf = own half-depth + 0.25`) spans from the areas data, so no bead hangs
  over a lantern strand or a lane prop. A prop that reaches the gutter gets a
  zero half, not a negative one.
- `dropsBead(spawn, time)` hangs a bead at `DROPS_BIRTH_OFFSET = 0.012` below
  the gutter and lets it fall to `DROPS_MAX_DEPTH = 0.42` over `DROPS_LIFE =
  0.38 s`, fading over the last `DROPS_FADE_TAIL = 0.18` of its life (full at
  the boundary, zero at p→1 — the spray.js convention).
- `dropsIntensity(seconds)` is `weatherSchedule(seconds).intensity` while
  raining, and a `surfaceWetness` residue capped below `DROPS_MIN_INTENSITY =
  WEATHER_RAIN_THRESHOLD` (0.05) when drying, so the residue winds the field
  down rather than leaving a ghost on the dry clock.
- `dropsEnabled(intensity, tier)` gates the per-frame pass off on the low tier
  and below the intensity threshold.
- `dropsGlowLevel(phaseId)` is `{ day: 0.55, dusk: 1, night: 0.5 }` so the bead
  opacity is a shade softer by day and half strength at night.

## The world (src/world.js, src/main.js)

One `InstancedMesh` of `PlaneGeometry(1, 1)` quads (`lane-canopy-drips`, 96
instances, `LaneCanopyDrips` material, `frustumCulled = false`), per-instance
colour = opacity/`DROPS_MAX_OPACITY` (so density hides by colour with no
rebuild). `paintDrips(seconds, tier, phase)` is called from `paintWeather`
(synchronous with `setClock`), from the `setQuality` re-derivation, and from
the frame loop via `updateDrips(dt)` (dt clamped to 0.1, gated on tier). The
environment handle exposes `drips`, `dripCount`, `paintDrips`, `updateDrips`,
`dripsOn`.

## Evidence

- tests/lanecanopydrops.test.mjs 20/20; manifest 10/10 (254 required files).
- scripts/test-round252.mjs 10/10 in the real booted game: named mesh 96,
  raining clock shows + beads fall, dry clock hides, every bead in its band,
  keep-outs 0 violations, density follows intensity, low tier hides and full
  restores, screenshot round252-lane-canopy-drips.png 527520 B (size only), no
  page errors.
