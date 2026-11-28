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

**Round 125 in progress (rain-wet lamp reflection streaks).** After the Round 124
puddles, the plaza lamp streaks were still phase-only: a lamp at night threw a
bright streak even when the paving was bone dry. New pure helpers in
`src/wetness.js`: `wetStreakOpacity(wetness, phaseStrength)` scales the authored
phase strength by clamped wetness, and `wetStreakVisible(wetness, tier)` gates
the field on tier and WETNESS_THRESHOLD; both junk-safe and bounded. Five new
unit cases in `tests/wetness.test.mjs` (wetness suite 22/22; full unit suite
1740/1740 green after the dist rebuild).
`src/world.js` integration: `paintWetStreak` now takes clock seconds, re-derived
from `weatherClock` on phase-only repaints; `paintWeather` repaints streaks from
the exact seconds; the TDZ on `puddleWetScale` exposed by the first browser boot
was fixed by declaring the binding before `placePuddles(0)`. Three new browser
checks in `scripts/test-round2.mjs` sample the real `wet-streak` mesh at t=138
(wet night), t=114 (dry night), t=126 (drying night) and across a tier flip.
Also updated the Round 115 streak checks to sample a wet night (t=138) because
the streak now correctly stays hidden on dry stone.

Sources committed at `d555dbc`; dist rebuilt and committed at `0f442d0`;
checkpoint at `a144270`, which is also the exact head in publish.json.
Browser verification is blocked by host CPU contention: several full desktop
runs and the Round 125 mobile run stalled in `waitForBoot` (the mobile run logged
a 30-second chunk and then made no progress), and orphaned SwiftShader/server
processes had to be killed. A quick boot probe with the same harness showed the
game API present and no page errors, so the early TDZ regression is resolved.
Desktop and mobile results remain unverified this round.

## Next steps
1. Re-run the full desktop browser suite on a quiet host: confirm the three new
   wet-streak checks and the updated Round 115 checks pass, and that the Round 94
   puddle count/tier checks still hold.
2. Mobile was attempted for Round 125 and hung in `waitForBoot` on this host;
   only retry when the host is quieter.
3. Continue the graphics-realism priority with the next distinct beat once the
   browser verifications are settled.
