## Current task

Round 167 (audible cue for overheard NPC exchanges) implemented and committed at head db8830c: pure `src/ambientcue.js` owns the marker (`AMBIENT_CUE='work'` at 0.05 gain, gated by `canAmbientCue` inside the same 5 m earshot as `canOverhear` so sound and text never disagree); `src/audio.js` gained `playScaled(name, gain)`; `maybeStartAmbient` in main.js cues the pair when it starts and the player is in earshot; `api.audio.playScaled` and `api.ambientCue` exposed. Unit 2341/2341 PASS (incl. 12 new ambientcue cases, 3 new playScaled cases). Focused check `scripts/test-round167.mjs` 5/5 PASS (screenshot 730792 bytes, no page errors). Full desktop suite (test-round2.mjs) 463/463 PASS exit 0. Release verifications at head db8830c: tests da211352 completed exitCode 0 unchanged; browser e17a1a9e completed exitCode 0 unchanged; mobile 65330ea7 queued. Release body /worker/state/publish-body-r167.md and self-review /worker/state/review-r167.md written. Round 166 release f66245e0 still at pull_request (PR #63); e5c4cf05 host-blocked stale_evidence — keep reporting.

## Next steps

1. Finish the full desktop + mobile browser suites at head cf50148, then queue the Round 167 trusted-release verification batch (tests, browser, mobile) at the final clean head and commit nothing until it completes.
2. Watch Round 166 release f66245e0 (pull_request, PR #63) and keep reporting the e5c4cf05 stale_evidence gate in needs-supervision.json.
3. Next round: pick the next audio/visual increment.
