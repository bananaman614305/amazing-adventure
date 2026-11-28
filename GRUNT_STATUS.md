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

**Round 128 (tree canopy wind sway): pure module, integration and browser checks
written; verification pending.** `src/canopysway.js` + 20 unit tests (seeded
per-tree phase, bounded lean/twist from the shared wind field, junk-safe, full
tier only) are in place; `world.js` sways each upgraded tree-model group and
resets it upright on low, and `main.js` calls the per-frame pass. Manifest and
release-manifest regenerated. Focused tests 30/30 pass. Two browser checks were
added after the Round 127 block. Round 127 was fully verified and published as
PR #59 at fd04d42 (desktop 425/425, mobile 184/184, unit 1800/1800). Trusted
release channel is blocked by host infrastructure; PR-only fallback in use.

## Next steps
1. Finish reviewing the Round 128 browser checks, commit sources, rebuild dist
   from a clean tree, run the full unit suite, then one desktop browser suite to
   confirm the new checks and no console errors.
2. Update this checkpoint with exact evidence, write publish.json at the final
   committed head, and end the turn.
