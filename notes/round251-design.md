# Round 251 — the market lane gets the roof its sound and HUD already claim

## The gap

Rounds 247 and 250 taught the ear and the HUD that the lane is roofed: the
rain bed muffles it (`rainbed.js COVERED_AREAS`) and the clock pill reads
"Rain on the roof" (`hudweather.js`). The eye was never told. Over the lane
the sky stayed open and the rain streaks the visible field draws fell through
it — three surfaces disagreeing with the sight. The visible rain already misses
the lane (80 raindrop spawns are a disc of radius 18 m, so none land in the
lane box; 28 splash sites with their keep-outs likewise), so the missing piece
was never clipping the rain — it was the visual referent the sound and the
pill describe.

## The change

- `src/laneceiling.js` (new pure module; imports lane constants from
  `areas.js`):
  - `laneTallestFixed()` — measures the highest thing the covered span must
    clear: the tallest bunting dip (z −23.8, 2.75 − 0.16 = 2.59 m), the
    lantern bottoms, and the props inside the span, with the lamp post
    exempt by construction because it stands beyond the far end.
  - `laneEaveHeight()` — the eave is derived (tallest + `LANE_CEILING_CLEARANCE`
    0.3 m = 2.89 m), capped at the 3 m wall tops, so a future lower strand
    raises the eave instead of being clipped.
  - `laneCeilingSpan()` — the covered stretch, z −24.4 … −18.4, leaving the
    gate approach and the far dark end (lamp post, barrel) open.
  - `laneCeilingPlanes()` — two pitched half-planes in the exact
    `{ x, z, y, width, depth, yaw, pitch }` frame `shingles.js` and
    `roofedge.js` read: the west half is yaw −π/2 with its far edge (the eave)
    just outside the west wall and its near edge (the ridge) at the lane
    centre; the east half mirrors it. `y` is the top face at the plane centre,
    derived from the slab's own geometry: `eave + slabDrop + edgeRise *
    (half/2)` = 3.469 m at the centre (3.931 m at the ridge, above the 3 m
    walls), where `laneCeilingSlabDrop()` = 0.12·cos(tilt) is the vertical
    distance from the top face to the underside and `laneCeilingEdgeRise()` =
    sin(tilt) is the top face's drop per metre of depth.
  - `laneRidgeBeam()` — the level timber that closes the seam at the ridge
    (y 3.931 m).
  - `laneCeilingClear({ strands, props })` — the guard: the eave must clear
    the tallest fixed thing and stay under the wall tops, and the lamp post
    must stay outside the span; refuses a post moved into the span or a strand
    hung higher than the walls.
  - Total on junk; no Three.js, DOM, clock or `Math.random`.
- `src/world.js` — the canopy group `lane-canopy` with `lane-canopy-deck-west`,
  `lane-canopy-deck-east` (thin boxes yawed then tilted by `atan(pitch)`, the
  same composition `placeShingles` uses) and `lane-canopy-ridge` (share
  `laneWood`); registered in `propGroups` so the roof family's shingle map
  dresses the decks (`LaneCanopyRoof`); the two planes are appended to
  `roofPlanes` so the existing shingle and fascia/drip/barge passes dress
  them with no second code path. Static meshes, so they stay on the low tier.
- `src/manifest.js` lists `src/laneceiling.js` (253 required files);
  release-manifest regenerated.

## The split

Planned as three subagents (pure module + tests; world.js integration; browser
check). Subagents were unavailable on the free pool earlier this round, so the
work was done directly as in rounds 247–250.

## Tests

- `tests/laneceiling.test.mjs` (8): eave clears the tallest fixed thing and
  fits under the walls; the tallest is the highest strand dip, not the lamp
  post; the span leaves both ends open; the planes sit in the shingle frame
  with eaves at the wall sides and the ridge at the lane centre; the ridge
  beam lines up; the guard refuses a post in the span and a strand above the
  walls; the slab underside (not its top face) is what clears the bunting,
  pinned with the sin(tilt) arithmetic and the helpers' junk-input totality;
  determinism and finiteness.
- `scripts/test-round251.mjs` (8 browser checks): the named canopy meshes
  exist; upward rays from the walkway hit a deck while the gate and far end
  stay open; the canopy's lowest point clears the bunting dips and stays
  under the wall tops; the low tier keeps the canopy; the shingle field gains
  the canopy courses; screenshot (size only) and no page errors.

## Limitations

- The canopy is opaque; looking down the lane from the gate you now see a
  roof instead of sky, which is the point, but there is no gap at the ridge
  to read light through (the header explains why a sealed ridge was chosen:
  the seam would otherwise read as two edges butting in the air).
- The rain field still does not spawn drops above the canopy at all (they
  already missed the lane box) — no change to the rain was needed.
- The desktop suite's roof checks (`scripts/test-round2.mjs`, rounds 103 and
  104) had been written when the only roofs were the four plaza planes, all
  sloping along z. Appending the canopy planes to `roofPlanes` therefore
  dressed the canopy with the existing passes *and* fed 218 canopy shingles
  and 10 canopy trim boards into checks that had no canopy entry, so the
  release browser verification failed 448/451 ("no roof under it"). The roof
  lists now carry an `axis` field: the plaza roofs slope along z, the canopy
  halves along x (yaw ∓π/2), with the sign folding the yaw so each eave lands
  on the side the frame puts it; the fascia/drip/barge matching reads the
  slope axis and the rake edge on the cross axis. Pinned counts are now 500
  shingles, 12 boards, 4 drips, 4 fascias, 8 barges. Nothing in the game code
  changed for this — the world had dressed the canopy exactly as designed;
  the test was the stale party. The same run also hit a host-side abort after
  a screenshot capture killed the browser target on this software-rendered
  machine (`WARN screenshot round22-parapet.png skipped ... Target closed`),
  which is the round-160/193 class of stall, not a game defect.
