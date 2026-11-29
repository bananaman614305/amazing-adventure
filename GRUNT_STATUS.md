## Current task

**Round 135 (continuous blend of clouds and fireflies across phase
boundaries): pure modules, tests, world.js wiring and main.js wiring
committed; unit suite 1907/1907 pass; desktop browser suite running in
background. Mobile suite could not boot on this host last round (waitForBoot
timeout after 180 s) — recorded, not blocking.**
`src/clouds.js` gained `cloudOpacityAt(seconds, window)` and
`cloudColorAt(seconds, window)` which blend the layer's opacity and tint across
the day/dusk (70), dusk/night (105) and night/day (180, wrap) boundaries with a
12-second smoothstep window. `src/fireflies.js` gained
`fireflyGlowLevelAt(seconds, window)` with the same window shape. `src/world.js`
paints both from the clock on the full tier and keeps the phase anchors on the
low tier; `src/main.js` calls `paintCloudsAt` and `paintFirefliesAt` from both
syncPhase and the frame loop. A real-browser probe confirmed the field blends
continuously (cloud opacity 0.55 -> 0.4 -> 0.12 across the windows, firefly
glow 0.05 -> 1 through the night window) and the low tier holds the authored
phase anchors on the interiors.

## Next steps
1. Desktop browser suite for Round 135 running in background; on green, run the
   mobile suite once (expect the host boot timeout, record if it repeats).
2. Publish Round 135 via the PR-only fallback at the final committed HEAD
   (9d8c042), body recording unit 1907/1907, desktop count, probe evidence,
   and the mobile boot limitation.
3. Round 136 candidates: continuous blending of the moon disc opacity across
   phase boundaries (moonpath), then perimeter wall shadows.
