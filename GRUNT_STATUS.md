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

**Round 127 in progress: far treeline silhouette (integrated; verification pending).**
New pure `src/treeline.js` (17 tests) places 48 seeded dark-triangle crowns on
a ring at radius 108 m, just inside the horizon ridge, with per-phase
tint/opacity and junk-safe exports. Integrated into `src/world.js` as a named
`sky-treeline` mesh (BufferGeometry from treelineArray, MeshBasicMaterial
`Treeline`), painted in applyPhase and re-derived on tier flips; two browser
checks added (existence/vertex count/material, phase tint+opacity change).
Sources committed at f8540b6; dist rebuild is blocked by the dirty tree
(GRUNT_STATUS.md edit). Round 126 fully verified (desktop 423/423, mobile
183/184 with one host-contention fps reading, unit 1800/1800; trusted
verifications tests/browser/mobile all exit 0 at eadf394). Trusted release
channel still blocked by host infrastructure; PR-only fallback in use.

## Next steps
1. Commit the GRUNT_STATUS.md update, rebuild dist, run the unit suite, and run
   one desktop browser pass to confirm the two new treeline checks and no
   console errors.
2. If green, update GRUNT_STATUS.md with evidence, refresh publish.json at the
   new head, and end the turn.
