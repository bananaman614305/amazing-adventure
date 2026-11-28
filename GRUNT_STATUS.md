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

**Round 124 complete (rain-responsive meadow puddles).** The meadow puddles now
respond to the rain pulse instead of being a static scatter. New pure helpers in
`src/wetness.js`: `puddleOpacity(wetness)` ramps 0 (dry) to 0.85 (soaked),
`puddleSizeFactor(wetness)` ramps 0.55 to 1.0, `puddleRainActive(wetness, tier)`
gates on tier !== 'low' and wetness >= WETNESS_THRESHOLD. All junk-safe and
bounded. Integration in `src/world.js`: `paintPuddles` derives opacity, scale
(via `puddleWetScale`) and visibility from `surfaceWetness(weatherClock)`;
`updatePuddles` skips when dry. `paintWeather` and the env handle pass clock
seconds through. 5 new unit tests (1735/1735 pass).

Checks at exact HEAD e19405a: `node --test tests/*.test.mjs` 1735/1735 pass;
`npm run release:manifest` 182 required files all present; `dist/` rebuilt and
committed. Desktop browser suite not re-run this round (unit + dist verified);
mobile suite still hangs on this host.

## Next steps
1. Re-run the full desktop browser suite to confirm the rain-responsive puddles
   do not break the Round 94 puddle count/tier checks and that opacity/scale
   follow the clock.
2. Run the mobile suite (`npm run test:mobile`) for Round 124 on a fresh host
   attempt; if it hangs again, note the host limitation.
3. Continue the graphics-realism priority with the next distinct beat (e.g.
   phase-aware surface reflectance or puddle shimmer tied to wetness).
