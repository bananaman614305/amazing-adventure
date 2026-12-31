# Round 264 — splash rings reach the lane's open ends

## Problem

The rain splash field (`splash.js splashSpawns`, the `rain-splash` instanced
mesh) samples only the courtyard square [-17, 17] on both axes. The market
lane sits at x 6..14 and z -26..-17.5, almost entirely outside that square, so
the lane got no impact rings at all. Rounds 261–263 made the rain streaks
hidden under the canopy and the open-sky strips at the lane's ends (the gate
approach z -18.4..-17.5 and the far dark end z -26..-24.4) visibly wet, read as
open sky and heard as the open bed — but the soaked floor there never ticked
with the drops landing on it, while the plaza paving did.

## Rule

New in `src/splash.js` (imports `LANE` from areas.js, `laneCeilingSpan` from
laneceiling.js and `rainCoveredPoint` from raincover.js — no cycle: none of
those import splash.js):

- `splashLaneStrips()` — the two open-sky strips as rectangles: gate approach
  (`minZ` = ceiling south edge -18.4, `maxZ` = LANE.maxZ -17.5) and far dark
  end (`minZ` = LANE.minZ -26, `maxZ` = ceiling north edge -24.4), both across
  the full lane x span. Derived from the same constants the canopy and the
  covered-rain rule read.
- `splashLaneSpawns(options)` — same descriptor shape as `splashSpawns`
  (`{x, z, phase, speed, size}`), `SPLASH_LANE_COUNT` (10) sites by default,
  sampled uniformly across the two strips weighted by strip length, rejecting
  any candidate under the canopy box (`rainCoveredPoint`) or inside a
  keep-out circle (the lane props). Junk options fall back to defaults; count
  clamps into [0, SPLASH_MAX_COUNT]; deterministic for identical inputs. If
  every random attempt is rejected, a deterministic grid scan over the strips
  takes the first open, clear point; only if the whole grid is blocked does it
  fall back to the gate-approach midpoint (always in the open strip, never the
  plaza centre or under the roof).

The plaza `splashSpawns()` is untouched (28 sites, same seed, same order).

## Wiring

`src/world.js`: the splash build is now one `buildSplashField(name, spawnsList)`
helper creating the instanced mesh, its per-instance band/alpha attributes and
its `place()` pass; both fields share the single `RainSplash` material. The
plaza field keeps the name `rain-splash` and count 56; the lane field is
`rain-splash-lane` with count 20 (10 sites × 2 rings), keep-outs the lane
props. `paintSplashes` and `updateSplashes` iterate both fields with the same
intensity/tier gate, so the lane rings drop on the low tier and in dry weather
exactly like the plaza ones. The environment handle exposes `splashesLane` and
`splashLaneCount`.

## Checks

- `tests/splash.test.mjs`: five new round-264 tests — strips are the two open
  ends; spawns lie only in the strips, never covered, both ends populated at a
  large count; determinism and junk-option defaults; keep-out circles honoured
  and a fully blocked lane still lands in the open gate strip; rings through
  `splashRing` stay finite. Suite 36/36; splash+raincover+laneends+rainroof
  63/63.
- `scripts/test-round264.mjs`: 6 browser checks — pure rule in-page; mesh
  count/material/positions (y = 0.026 = LANE_SURFACE_Y + lift) with plaza
  still 56; visible at clock 138 on full tier, hidden dry (114) and low,
  restored; `updateSplashes(0.5)` moves the lane matrices; screenshot
  round264-lane-splash.png 883432 B (size only); no page errors.

## Left out

Puddles still never appear in the lane (`puddleSpawns` samples the ±16.4
plaza square), so the open ends show soaked paving without standing water;
`puddleannounce` remains plaza-only. That is the next candidate.
