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

**Round 128 (tree canopy wind sway): verified green.** `src/canopysway.js` +
20 unit tests (seeded per-tree phase, bounded lean/twist from the shared wind
field, junk-safe, full tier only) landed; `world.js` sways each upgraded
tree-model group and resets it upright on low, `main.js` calls the per-frame
pass, manifest + release-manifest regenerated. Unit suite 1820/1820 exit 0 at
HEAD 101ce5d. Desktop browser 427/427 pass (both new canopy checks pass, no
console errors). Mobile 184/184 pass, no console errors (profiles iPhone 13
10fps · Pixel 7 1.1fps · iPhone SE 1.7fps · iPhone 13 landscape 1.1fps).
Round 127 published as PR #59 at fd04d42. Trusted release channel blocked by
host infrastructure; PR-only fallback in use.

## Next steps
1. Write publish.json at HEAD 101ce5d with a Round 128 body, end the turn, and
   read publish-result.json next cycle.
2. Choose the next graphics-realism chunk (round 129): candidate per-phase fog
   density matched to the daynight exposure curve, or terrain variation map via
   Kaggle. Begin the round pattern: pure module, unit tests, world.js
   integration, manifest, browser checks, dist rebuild, checkpoint.
