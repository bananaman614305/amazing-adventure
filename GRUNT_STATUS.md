## Current task

Round 163 (footstep stereo pan) is implemented and committed: pure `src/step-pan.js` (listener/source/yaw → StereoPanner value, clamped, total), `audio.step()` now takes `pan` and records it, `src/main.js` wires NPC steps through `stepPan` and exposes `api.npcFootsteps.panOf()`/`panLog()` plus `api.stepPan`, `collectNpcSteps` echoes x/z, manifest updated. Unit tests: step-pan 14/14, audio 64/64, npc-footsteps 41/41; full suite 2276/2276 green after dist rebuild (214 files, commit 53aef50). Desktop browser check `scripts/test-round163.mjs` is running for evidence. Releases: fdd3e12f (162) and 45e4fbac (161) both phase pull_request (PR #63); e5c4cf05 still host-blocked stale_evidence.

## Next steps

1. Collect desktop + mobile browser evidence for Round 163 (`scripts/test-round163.mjs`), fix any failures, then queue trusted release at clean HEAD with verify ids.
2. Watch releases fdd3e12f / 45e4fbac (advance when the host allows; report deployed only after the exact Pages build is verified) and keep reporting the e5c4cf05 host gate in needs-supervision.json at head 53aef50.
3. After pan: lantern light dapple at night on the lane floor, then keep the lane murmur bed honest at night.
