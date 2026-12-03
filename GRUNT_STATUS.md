## Current task

Round 175 (branch `grunt/round175-wick-glow`, head 94bc653 / dist commit) — **built and green**. The wick round finally changes the square:

1. **New pure module `src/lamps.js`** declares the four plaza lamp posts (`PLAZA_LAMPS`), the south-east post the wick hotspot was meant to be at (`WICKS_LAMP`/`WICKS_SPOT`, range 2.2), and the trimmed-wick glow scales (`WICKS_GLOW`, lightScale 1.4 / emissiveScale 1.3, dusk/night only). The hotspot moved from the middle of the square (old (2.6,-6.2)) onto a real lamp, so trimming the wicks is honest: `src/areas.js` re-exports `WICKS_SPOT`, `tests/wicks.test.mjs` now asserts the hotspot sits on a lamp.
2. **`src/world.js`** builds the posts from `PLAZA_LAMPS`, and a new `environment.setPlazaGlow(state, phaseId)` (called from `main.js` phase sync and after a successful trim) applies the glow scales to the four lamps' PointLight intensities and bulb emissives; `applyPhase` re-applies the last answer from `environment.plazaGlowState` when the phase changes, so the glow survives a phase transition within the night and dawn clears it. Public API gains `api.plazaGlow()` and `api.WICKS_SPOT`.
3. **`CREDITS.md`** rewritten to a complete, honestly-sourced table: all 21 GLBs and 25 texture families (75 WebPs) listed with source/licence; the unverifiable "losslessly re-encoded" claim removed and replaced by a verified lossy set (banner_albedo, leaf_*, plaza_floor*, plaza_floor_v2*, roof_*, terrain_v3_*), cross-checked by an independent WebP chunk scan.

Verified locally: unit **2434/2434**, focused `scripts/test-round175.mjs` **8/8** (untrimmed baseline at dusk, all four lamps equal, trim lifts by exactly 1.4/1.3, refused repeat is a no-op, glow holds through night and clears at dawn, save-slot trim re-derives, hotspot on the south-east lamp not the plaza centre, no page errors), manifest 223 files, dist rebuilt and committed (head 94bc653).

Also recorded: **Round 172** release `e288f25c-1fe9-4cbd-9231-757e2a253966` is **deployed** (PR #65, merge `ea7fd55`, pages commit `3a635e5`), exact Pages build verified against dist at head e17a892. **Round 171** (release d5df4a2e, head 7fef123) is **blocked / stale_evidence** — main advanced past its head, so publication cannot act on it; it is superseded by the Round 172 deploy, not separately deployed. **Round 174** (Sable terrace reach, Halden gate line, rope description) is complete: unit 2426/2426, focused test-round174.mjs 6/6, dist committed.

## Next steps
1. Submit Round 175 via the trusted release channel: queue verifications at head 94bc653 (tree clean), prepare with the three verification ids, self-review approve (<=2000 char summary), advance, confirm the exact Pages build.
2. Watch Round 171: it is blocked/stale_evidence; do not retry or report it as deployed.
