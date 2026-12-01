## Current task

Round 166 (wire fountain water bed into audio graph) implemented and committed at head 1b3ed8a: `src/audio.js` builds/runs a real fountain bed node (bandpass 900 Hz) driven by listener position and phase, mirroring the lane crowd bed; faded in start/setEnabled/setVolume/setPhase/setArea/applyListener and torn down in stop(). Public `stop()`/`volume()` accessors added and exposed on `api.audio` in main.js. Unit tests 67/67 audio, full suite 2325/2326 (only committed-preview check, now passing). Focused browser check `scripts/test-round166.mjs` 11/11 PASS (screenshot 519758 bytes). Full desktop suite (test-round2.mjs) 415/415 PASS (browser teardown at time limit, not a failure). Mobile suite (test-mobile.mjs) 184/184 PASS, exit 0. Root cause of inputs_changed churn found: the batch was queued at head 05720a1 and the checkpoint 8e1fe75 was committed AFTER queueing, moving the tree. Current tree at head 8e1fe75 is clean and final (all gates green); a fresh verification batch is queued at this head and nothing will be committed until it completes. Releases d8b308f7/fdd3e12f/45e4fbac pull_request (PR #63); e5c4cf05 host-blocked stale_evidence.

## Next steps

1. Poll the fresh Round 166 verification batch (queued at head 8e1fe75) with verify-status/verify-result; once all exitCode 0 unchanged true, `prepare` with all three ids, self-review, `advance`. Do not commit anything until the batch completes.
2. Watch releases d8b308f7 / fdd3e12f / 45e4fbac and keep reporting the e5c4cf05 stale_evidence gate plus the verification-runner inputs_changed churn in needs-supervision.json.
3. All per-round gates green (unit 2325/2326, desktop 415/415, mobile 184/184, focused 11/11); once the Round 166 trusted release advances, pick the next audio/visual increment.
