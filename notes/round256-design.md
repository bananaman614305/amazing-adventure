# Round 256 — the lane floor stays damp under the canopy

## The gap

Round 251 gave the market lane a real roof (canopy planes between
LANE_CEILING_Z_MIN and LANE_CEILING_Z_MAX, eave overhang 0.3 m), and rounds
247/250/254 taught the rain bed, the HUD pill, the describe key and the look
texts to say "on the roof". The ground never learned it: `paintWetFloor` in
`src/world.js` wet the whole `lane-floor` mesh with the open-sky
`surfaceWetness(seconds)` even under the canopy, and the wet-step sound was
area-blind (`reportRain` set the player's step wetness from `surfaceWetness`
and `api.audio.wetStep.wetness()`/`shift()` defaulted to it wherever the player
stood). Under the roof in a shower the cobbles read as soaked as the open
plaza and the footsteps kept their open-shower timbre.

## Change

- **New pure module `src/raincover.js`** (added to `REQUIRED_FILES`,
  manifest regenerated):
  - `RAIN_COVER_FACTOR = rainCoverFactor('lane')` (0.35 — the same covered
    factor the rain bed already uses; the averaging in `surfaceWetness` is
    linear in the rain input, so multiplying by the factor is exactly the
    "35 % of the rain reaches the ground" model).
  - `rainCoverBox()` — the canopy footprint: x from `LANE.minX −
    LANE_EAVE_OVERHANG` to `LANE.maxX + LANE_EAVE_OVERHANG` (5.7 … 14.3) and z
    from `laneCeilingSpan().minZ` to `.maxZ` (−24.4 … −18.4); the gate approach
    and the far dark end stay open sky.
  - `rainCoveredPoint(x, z)` (closed box; junk coordinates read as open),
    `coverFactorAt(x, z)` (covered factor or 1), `groundWetness(seconds, x, z)`
    (`surfaceWetness × coverFactorAt`), `coveredFloorWetness(seconds)`
    (`surfaceWetness × RAIN_COVER_FACTOR` — the covered deck's rule). Total,
    no clock reads, no randomness, no Three.js.
- **`src/wetness.js`**: `floorFinishForWetness(wetness, baseRoughness)` — the
  body of `wetFloorFinish` extracted so the covered deck and the open floors
  share one recipe; `wetFloorFinish(seconds, base)` now calls it with
  `surfaceWetness(seconds)` (byte-identical results).
- **`src/world.js`**:
  - A coplanar `lane-floor-covered` plane over the covered span (same 8 m width,
    z from the ceiling span, y 0.021 = 1 mm above the lane floor), with its own
    cobble-family material (cloned textures, same world tile density) whose
    `userData.wetBaseRoughness/wetBaseColor` are captured like the lane floor's.
    One extra draw call on every tier, like the lane floor itself.
  - `paintWetFloor` paints the covered deck from `floorFinishForWetness(
    coveredFloorWetness(seconds), …)` and leaves the whole `lane-floor` mesh on
    `wetFloorFinish` (open-sky) as the fallback / open ends.
- **`src/main.js`**: `playerGroundWetness(seconds)` = `groundWetness` at the
  player's position (fallback `surfaceWetness` on error). Used for:
  - the per-step `wetness` argument to `sound.step({...})` in the frame loop;
  - the `sound.setStepWetness(...)` report in `reportRain`;
  - the `api.audio.wetStep.wetness()` and default `shift()` hooks.

  At the plaza spawn the value is exactly `surfaceWetness(t)`, so round 248's
  check and `tests/audio.test.mjs` are unchanged in the open.

## Tests

- `tests/raincover.test.mjs` (new): factor equals the rain bed's, box equals
  the canopy footprint, closed edges, gate approach/far end open, junk
  coordinates open, `groundWetness` scaling, monotonic/dry behaviour,
  `coveredFloorWetness`, `floorFinishForWetness` == `wetFloorFinish`, junk
  guards, determinism.
- `tests/wetness.test.mjs` unchanged (25 tests) — `wetFloorFinish` identity.
- `scripts/test-round256.mjs` (browser, 11 checks): covered mesh exists and
  spans the canopy z span with the cobble map; at t=75 the covered deck is
  matte-er than the open lane floor and the plaza; dry returns to base; the
  low tier keeps the damp finish; `wetStep.wetness()`/`shift()` follow the
  spot (covered under the canopy, open on the plaza, open at the gate
  approach); a real walk under the canopy schedules lane steps recorded as
  damp (above dry floor, below the open-sky wetness); screenshot
  `round256-covered-floor.png`; no page errors.
