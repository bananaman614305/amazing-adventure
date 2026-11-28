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

**Round 126 complete in source; browser suite still unverified (rain splash rings
and ragged puddle edges).** Two pure modules: `src/splash.js` deterministically
places 28 impact sites inside the plaza and expands two thin fading rings per
active site from recent-rain intensity; `src/puddleedge.js` produces a seeded
64x64 soft/ragged edge profile. Together they add 43 unit cases (focused suite
53/53 with the manifest checks). `src/world.js` renders the rings as a named
`rain-splash` InstancedMesh with a `RainSplash` ShaderMaterial that is dropped on
the `low` tier, and bakes the pure edge profile into the puddle material's
green-channel alphaMap. Clock repaints and tier flips re-derive visibility. A
second build-time TDZ was fixed by passing `tier` and `phaseId` explicitly into
`paintSplashes`, matching the Round 125 pattern.

Three browser checks were added in `scripts/test-round2.mjs`: ring geometry and
expansion, wet/dry/low visibility, and baked alphaMap pixels, with a saved
`round126-rain-splash.png` screenshot. Sources committed at `243f178`, dist at
`07f61e3`, TDZ fix at `cee8bb1` and the rebuilt dist at `70a2c83`. Full unit
suite `1783/1783` exit 0 after the final dist rebuild. A same-harness boot probe
after the TDZ fix returned `{"splash":true,"splashCount":56,
"splashVisible":true,"alphaMap":true,"puddleCount":18}` with no page errors.
The full desktop suite produced no checks and was stopped after 10+ minutes on
this host, the same CPU/SwiftShader contention that blocked Rounds 125 and 126;
the desktop and mobile results remain unverified.

## Next steps
1. Retry the full desktop browser suite on a quieter host to confirm the three
   Round 126 checks and no console errors; kill orphaned Chrome/server processes
   first if the previous run left any.
2. If desktop passes, run the mobile suite once; continue to defer it if the
   host is still contended.
3. After browser results are settled, pick the next graphics-realism chunk and
   keep the round pattern (pure module, tests, integration, dist, checks).
