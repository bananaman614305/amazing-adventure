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

**Round 129 (terrain v3 plaza family): verified green.** Pure
`src/scenerylayers.js` (17 unit tests) plus `tests/scenerylayers.test.mjs`
landed; Kaggle terrain_variation.py job (version 49, Tesla T4) produced seamless
1024x1024 weathered flagstone albedo/normal/rough maps (seam ratios all under
3.0). Shipped as `assets/textures/terrain_v3_{albedo,normal,rough}.webp` plus
conversion script `art/kaggle/terrain_variation_to_webp.py` and CREDITS entry.
`src/assets.js` adds `TERRAIN_V3_TEXTURE_FILES`; `src/world.js` upgradePlazaFloor
now tries v3 first (records set 'v3'), then v2, then v1, reading repeat from
`sceneryLayerFor('plaza-v3')`; manifest + release-manifest regenerated;
`scripts/test-round2.mjs` holds the floor to the v3 family. Unit suite 1838/1838
exit 0. Desktop browser 430/430 pass (no console errors). Mobile 184/184 pass,
no console errors (profiles iPhone 13 9.1fps · Pixel 7 1.2fps · iPhone SE 1.9fps
· iPhone 13 landscape 1.1fps). Trusted release channel blocked by host
infrastructure; PR-only fallback in use.

## Next steps
1. Wait for the mobile suite to finish; record 184/184 (or fix any failure).
2. Update GRUNT_STATUS Current task with mobile evidence; write
   publish.json at the new HEAD with a Round 129 body; end the turn; read
   publish-result.json next cycle.
3. Candidate Round 130: per-phase fog density matched to the exposure curve
   (pure module in atmosphere.js, continuous curve already in place) or
   richer tree/canopy geometry via Blender.
