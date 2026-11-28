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

## Current task

**Round 127 verified green; mobile settled (184/184). Next chunk pending.**
Far treeline silhouette pure module + integration committed at 70279c7 (clean).
Unit suite 1800/1800 exit 0. Trusted verifications at HEAD 70279c7: tests
8c4f3ca8 exit 0, browser b9e837ff exit 0, mobile d0ade083 exit 0 (184/184
checks passed, no console errors; host fps readings low as documented). publish.json
still points at Round 126 head 092be25 and needs a refresh to 70279c7 with the
Round 127 body. Trusted release channel remains blocked by host infrastructure;
PR-only fallback in use. Standing priority: graphics realism (round 128).

## Next steps
1. Refresh publish.json at HEAD 70279c7 with a Round 127 body (treeline +
   puddle overflow guard) and end the turn.
2. Choose the next graphics-realism chunk (round 128). Candidate: per-phase fog
   density matched to the daynight exposure curve, or terrain variation map via
   Kaggle. Begin the round pattern: pure module, unit tests, world.js
   integration, manifest, browser checks, dist rebuild, checkpoint.

1. Poll trusted mobile verification d0ade083-6e0b-44b1-9270-f90710ec63e8; if it
   fails again and host load permits, run one local mobile suite, otherwise
   document the limitation.
2. On mobile result, refresh publish.json at HEAD 70279c7 with Round 127 body and
   end the turn.
3. Choose the next graphics-realism chunk (round 128) and begin the round
   pattern: pure module, unit tests, world.js integration, manifest, browser
   checks, dist rebuild, checkpoint.

1. Commit the GRUNT_STATUS.md update, rebuild dist, run the unit suite, and run
   one desktop browser pass to confirm the two new treeline checks and no
   console errors.
2. If green, update GRUNT_STATUS.md with evidence, refresh publish.json at the
   new head, and end the turn.
