## Current task

Round 165 (plaza fountain water bed) implemented and committed: pure `src/fountain-water.js` (fountainWaterGain, fountainWaterPhaseGain, fountainDistance, fountainWaterGainScale, 16/16 unit tests), debug hook `api.audio.fountainWater` (gain/phase) and `api.fountainWater` module re-export, manifest entry, browser check `scripts/test-round165.mjs` 9/9 PASS (screenshot 305954 bytes), full suite 2323/2323 green after dist rebuild (216 files, head 598e1b3). Releases: d8b308f7 (164) at pull_request (PR #63), fdd3e12f (162) and 45e4fbac (161) both pull_request (PR #63); e5c4cf05 still host-blocked stale_evidence.

## Next steps

1. Queue trusted release at clean committed HEAD 598e1b3 for Round 165: run `grunt-release verify release tests|browser|mobile`, poll full-UUID verify-status/verify-result, then `prepare` with all three verification ids, self-review, and `advance`; report deployed only after the exact Pages build is verified.
2. Watch releases d8b308f7 / fdd3e12f / 45e4fbac (advance when the host allows) and keep reporting the e5c4cf05 host gate in needs-supervision.json at head 598e1b3.
3. Next round: wire the fountain water bed into the audio graph as a real bed node driven by listener position and phase, mirroring the lane crowd bed.
