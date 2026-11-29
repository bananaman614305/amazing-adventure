## Current task

**Round 137 (perimeter wall shadows): complete and verified.** Pure module
(src/wallshadows.js), 13 unit tests, world.js integration (border-wall-shadows
group + border-wall-shadow-band InstancedMesh, 169 decals, yaw·flat composition),
manifest + dist rebuild. Focused browser evidence: 8/8 PASS (surface, decal
count 169, courtyard turf, aim along the day sun, flat + aimed for all 169,
per-phase opacity day 0.55/dusk 0.35/night 0.18, low-tier drop with restore).
Unit suite 1928/1928 pass. Commits c5d5f9e (sources) + 2113f59 (dist).
Round 136 published via PR-only fallback (head eb7113a, clean tree); publish.json
corrected and re-submitted, awaiting the supervisor's retry and PR number.
Round 137 to be published via the same PR-only fallback this cycle.

Quaternion finding (matters for the shipped game): THREE's Quaternion.multiply
is left-to-right operator composition (verified numerically against the vendored
r160 module: copy(r1).multiply(r2) applies r1 after r2). For a ground decal
the correct order is yaw.multiply(flat) — flat.multiply(yaw) puts the decal
normal horizontal, i.e. the decal stands on edge. My wall block uses
yaw.multiply(flat). The contact shadows (round 96) use copy(_csFlat)
.multiply(_csYaw) = flat.multiply(yaw), which by the same math stands the
prop-foot smudges on edge — a latent visual bug, NOT yet confirmed in the
browser (ground-truth probe died on a slow Chrome launch). Next round
candidate: fix placeContactShadows to yaw·flat composition and verify the
contact decals lie flat; do not mix that fix into this round.

Done: (1) src/wallshadows.js pure module, authored by a subagent and finished
by me — wallShadowRuns / wallShadowDecals(runs, gateGate) / WALL_SHADOW_PHASE_OPACITY
{day 0.55, dusk 0.35, night 0.18} / wallShadowOpacity / wallShadowsEnabled /
wallShadowYaw / WALL_SHADOW_INNER_OFFSET 0.5 / WALL_SHADOW_JITTER 0.35, seeded
mulberry32 per run, gate keep-clear at the opening faces x 8/11 with centres
inset half a max width from band ends. (2) tests/wallshadows.test.mjs: 13/13
green (agreement with NORTH_WALL_SEGMENTS and WORLD_SIZE, determinism, totality,
gate keep-clear, courtyard-turf placement, ranges, phase table, yaw branches).
(3) world.js integration: `border-wall-shadows` group + `border-wall-shadow-band`
InstancedMesh right after the trim group; placeWallShadows/paintWallShadows
mirror the contact shadows; environment exposes wallShadows/wallShadowCount/
paintWallShadows/wallShadowsOn; re-aim inside applySunCurve next to
placeContactShadows; re-derive in setQuality and applyPhase. No main.js
changes. (4) Manifest entry + release-manifest regenerated (195 files).

Quaternion finding (matters for the shipped game): THREE's Quaternion.multiply
is left-to-right operator composition (verified numerically against the
vendored r160 module: copy(r1).multiply(r2) applies r1 after r2). For a ground
decal the correct order is yaw.multiply(flat) — flat.multiply(yaw) puts the
decal normal horizontal, i.e. the decal stands on edge. My wall block uses
yaw.multiply(flat). The contact shadows (round 96) use copy(_csFlat)
.multiply(_csYaw) = flat.multiply(yaw), which by the same math stands the
prop-foot smudges on edge — a latent visual bug, NOT yet confirmed in the
browser (ground-truth probe died on a slow Chrome launch). Next round
candidate: fix placeContactShadows to _csYaw.multiply-style composition and
verify the contact decals lie flat; do not mix that fix into this round.

In flight: scripts/test-round137.mjs (surface, decal count 169, courtyard
placement, aim vs wallShadowYaw, per-phase opacity, low-tier drop with restore,
dusk screenshot). Awaiting its result; then the full unit suite
(1927/1928, only the dist-staleness check failing), one desktop browser
suite, dist rebuild, checkpoint, publish.**

Round 136 (continuous blend of the moon disc opacity across phase
boundaries): complete. Pure module, tests, world.js/main.js wiring, focused
browser suite (13 PASS / 0 FAIL), and dist rebuild all committed. Unit suite
1914/1915 pass (the only failure is the dist-staleness check resolved by the
rebuild commit). Publish attempted via PR-only fallback; publish-result.json
reported needs_attention ("Commit the clean working tree before publication")
because publish.json carried a stale head (5a89936, pre-checkpoint). publish.json
has been corrected to current HEAD eb7113a with a clean tree; awaiting the
supervisor's retry.
`src/moonpath.js` gained `MOON_DISC_BLEND_WINDOW` (12) and
`moonDiscOpacityAt(seconds, window)` blending the disc opacity (day 0 / dusk 0.3
/ night 1) across the 70, 105 and 180(wrap) boundaries on the same 12s
smoothstep schedule as the stars/clouds/fireflies, with non-finite input reading
as day (0). `src/world.js` `applyMoonCurve` now takes an optional clock and on
the full tier paints `moonDiscOpacityAt(clock)` instead of the round-133
dusk-climb modulation; the tier-flip resume re-paints the last blended opacity
so a flip never snaps a mid-fade disc. `src/main.js` passes `clockSeconds` as
the third argument from both syncPhase and the frame loop. `scripts/test-round136.mjs`
samples 14 clocks and asserts the painted opacity matches the pure sampler,
monotonic rises/falls in each window, the wrap, and low-tier anchors. Round 135
is published as PR #59 (head 6889564); the host-side release channel remains
blocked (needs-supervision.json, blocked_infrastructure).

## Next steps
1. Publish Round 137 via the PR-only fallback: write
   /worker/state/outbox/publish.json (branch grunt/round72-bunting-felt, base
   main, title, body with checks/evidence/limitations, head = 2113f59) and end
   the turn so the supervisor pushes without force.
2. Read /worker/state/outbox/publish-result.json next cycle to confirm the
   Round 136 and 137 PR numbers/heads.
3. Round 138 candidate: fix placeContactShadows quaternion order
   (flat.multiply(yaw) → yaw.multiply(flat)) and verify the prop smudges lie
   flat in the browser.
4. Run the mobile suite once (expect the host boot timeout, record if it
   repeats) and record the result.
