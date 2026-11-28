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

**Round 122 complete (clock-shaped light rain).** New pure module `src/weather.js`
decides an intermittent, phase-weighted shower over the 180-second cycle, seeded
drop spawns and fall positions. `src/world.js` turns it into one instanced
`rain-field` of thin gradient streaks; `paintWeather(seconds)` repaints from the
exact clock so a tier flip restores the current pulse. Rain drops on the low tier.
Three new browser checks cover field/fall, pulse/dry crossing and tier restore.

Checks at exact HEAD f50cb82: `node --test tests/*.test.mjs` **1718/1718 passed**;
desktop browser suite **414/414 checks passed** with rain evidence at t=15
`{"count":80,"visible":true,"opacity":0.15,"intensity":0.25}` and t=60 dry
`{"visible":false,"opacity":0,"intensity":0}`, low-tier `visible:false`, full
restored `visible:true`; no console errors. `dist/` rebuilt and committed.
Mobile suite in progress.

## Next steps
1. Finish Round 122 mobile verification; if green, refresh `publish.json` to
   final commit HEAD and record the result here.
2. Round 123: continue the graphics-realism priority with the next distinct
   beat (e.g. phase-aware surface reflectance or a wet-ground response that
   follows the new rain pulse).
3. Keep rounds 101-122 batched for `grunt-release` while the host commit cap
   blocks it; keep `publish.json` current per round.