## Current task

**Round 136 (continuous blend of the moon disc opacity across phase
boundaries): pure module, tests, world.js/main.js wiring, focused browser suite,
dist rebuild all committed. Unit suite 1914/1915 pass (the only failure is the
usual dist-staleness check which is resolved by the rebuild commit). Round 136
focused browser suite is running in the background on this host.**
`src/moonpath.js` gained `MOON_DISC_BLEND_WINDOW` (12) and
`moonDiscOpacityAt(seconds, window)` blending the disc opacity (day 0 / dusk 0.3
/ night 1) across the 70, 105 and 180(wrap) boundaries on the same 12s
smoothstep schedule as the stars/clouds/fireflies, with non-finite input reading
as day (0). `src/world.js` `applyMoonCurve` now takes an optional clock and on
the full tier paints `moonDiscOpacityAt(clock)` instead of the round-133
dusk-climb modulation; the tier-flip resume re-paints the last blended opacity
so a flip never snaps a mid-fade disc. `src/main.js` passes `clockSeconds` as
the third argument from both syncPhase and the frame loop. `scripts/test-round136.mjs`
samples 14 clocks and asserts the painted opacity matches the pure sampler,
monotonic rises/falls in each window, the wrap, and low-tier anchors. Round 135
is published as PR #59 (head 6889564); the host-side release channel remains
blocked (needs-supervision.json, blocked_infrastructure).

## Next steps
1. Collect the Round 136 focused browser suite result when it exits; fix any
   failing check before publishing.
2. Run the mobile suite once (expect the host boot timeout, record if it
   repeats) and record the result.
3. Publish Round 136 via the PR-only fallback at the final committed HEAD, body
   recording unit 1914/1915, desktop focused-suite count, and the mobile boot
   limitation.
