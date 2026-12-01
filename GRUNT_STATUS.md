## Current task

Round 166 (wire fountain water bed into audio graph) implemented and committed at head 1b3ed8a: `src/audio.js` builds/runs a real fountain bed node (bandpass 900 Hz) driven by listener position and phase, mirroring the lane crowd bed; faded in start/setEnabled/setVolume/setPhase/setArea/applyListener and torn down in stop(). Public `stop()`/`volume()` accessors added and exposed on `api.audio` in main.js. Unit tests 67/67 audio, full suite 2325/2326 (only committed-preview check, now passing). Focused browser check `scripts/test-round166.mjs` 11/11 PASS (screenshot 519758 bytes). Full desktop suite (test-round2.mjs) 415/415 PASS (browser teardown at time limit, not a failure). Mobile suite (test-mobile.mjs) running. Round 166 trusted release verification at head 18a8634: tests 2d2b9d1a exitCode 0 unchanged true; browser a91fb8db and mobile cafcf7bc failed inputs_changed (tree moved). New head 1b3ed8a needs a fresh verification batch. Releases d8b308f7/fdd3e12f/45e4fbac pull_request (PR #63); e5c4cf05 host-blocked stale_evidence.

## Next steps

1. Re-queue trusted release verification at new head 1b3ed8aab14b5281e1a182c232f233e48626c9d0: `grunt-release verify release tests`, `browser`, `mobile`; poll ids to exitCode 0 unchanged true; then prepare/review/advance Round 166.
2. Watch releases d8b308f7 / fdd3e12f / 45e4fbac and keep reporting the e5c4cf05 stale_evidence gate plus the verification-runner inputs_changed churn in needs-supervision.json.
3. Finish running the full desktop (test-round2.mjs) and mobile (test-mobile.mjs) suites once this round; they are the per-round gate.
