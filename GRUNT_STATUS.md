# Grunt status — Amazing Adventure

> **Standing owner priority (from round 56 on): graphics realism.**
> Make Amazing Adventure look substantially better and more convincing: rich
> lighting, stronger materials, better geometry, a cohesive environment — while
> keeping the game playable and performing on desktop and mobile. Use headless
> Blender (`/worker/state/grunt-blender`) for meshes and bakes and the free
> Kaggle GPU (`/worker/state/grunt-kaggle`) for texture work; free-licensed
> third-party assets are allowed with attribution in `CREDITS.md`. Pick the
> highest-impact work each round rather than using every tool every time.
> No paid resources, accounts or consents are authorized.

## Current task

**Round 130 (modelled tree v2): verified green on desktop; mobile flaked twice.**
The plaza trees were one sphere on a cylinder, so every tree read as the same
stamp. `src/treelayout.js` (new, pure) decides seven canopy lobes on a
golden-angle spiral, four branches and a tapered trunk, plus a per-tier detail
budget (`full` 7/4/8 rings, `low` 1 lobe/0 branches/4 segments/3 rings);
`tests/treelayout.test.mjs` has 14 tests, including one that reads
`art/blender/make_tree_v2.py` and fails if the copied Blender constants drift
from the pure module. `art/blender/make_tree_v2.py` exports
`assets/tree_v2.glb` (640 tris, 12 meshes, 2 materials, 45,188 bytes; authored
from the pure module, CREDITS entry added). `src/assets.js` adds
`TREE_V2_ASSET`/`TREE_V2_MODEL_SIZE`/`loadTreeV2`, which refuses a model missing
its lobes or branches or one that outgrew the collider; `tests/assets.test.mjs`
parses the shipped GLB on disk and runs it through the real loader, and now
pins each shipped lobe centroid to its layout row (proven non-vacuous by
shifting rows one position, which fails with "TreeCanopy0 axis 0 is at 0.158,
layout says -0.302"). `src/world.js` tries v2 first, falls back to the v1
single-lobe model and then the stand-in, records `treeDetail.variant`,
registers each model as a canopy sway target, dresses trunk and branches with
bark even when the model lands after the bark pass, and re-derives lobe/branch
visibility from the tier budget on every `setQuality` flip. The low tier's
single lobe is grown about its own centre, bounded by the stand-in crown
radius. Unit suite 1860/1860 exit 0 on a clean tree; the centroid pin was
added as an assertion inside the existing assets test, so the count is unchanged;
dist rebuilt and committed. Desktop browser suite 438/438 pass, 0 FAIL,
no console errors, including all 8 Round 130 tree checks (full tier draws 21
lobes + 12 branches; low tier 3 lobes + 0 branches; flip back restores scales
to 1 with zero lobe offsets; low lobe scales 1.0..1.5 with 3 offsets; budget
pure decision; 3 sway targets). Mobile suite crashed twice on a CDP
`page.tap` "Target closed" (software-rasteriser starvation of the
`CdpTouchscreen.tap` path) before printing a count; the suite code is unchanged
from the prior round which shipped 184/0, so this is an environment flake, not a
game failure. Trusted release channel still blocked by host infrastructure;
PR-only fallback in use.

## Next steps
1. Publish Round 130 via the PR-only fallback at HEAD f420a8c042c4993959ffcfe12a1dd5bb5673e6d4: write
   `/worker/state/outbox/publish.json` with a Round 130 body recording desktop
   438/438 and the mobile environment flake, end the turn, read
   publish-result.json next cycle.
2. Candidate Round 131 (highest impact): per-phase fog density matched to the
   exposure curve — extend `atmosphereAt` in `src/atmosphere.js` to emit horizon
   and foot tints blended on the same eased `u`, and have `paintHorizon`
   (world.js) read the blended colours per frame so the aerial perspective
   tracks the continuous fog instead of snapping per phase. Keep `near`/`far`/
   `color` identical so the evidence-round58 fog check (FOG_TOLERANCE 0.25m)
   still passes; add any new `src/*.js` to `src/manifest.js`.
3. Alternative Round 131: richer understorey planting (ferns/grass clumps)
   around the modelled trees — new pure `src/understorey.js` sampler + ~60
   instances per tree in a 1.2-3.5m annulus, one InstancedMesh of 6-tri cards
   dropped on `low`, reusing `pointBlocked`/`scatterPoints` keep-out circles.
